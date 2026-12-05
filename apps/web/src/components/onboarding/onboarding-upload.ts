import { ApiError } from "@/lib/member-api";
import {
  completeMediaUploads,
  type MediaUploadReservation,
  type MediaView,
  type PhotoUploadKind,
  reserveMediaUploads,
} from "./onboarding-api";
import { preparePhoto } from "./onboarding-image";

export type PhotoUploadPhase =
  | "Preparing photo…"
  | "Preparing photos…"
  | "Uploading photo…"
  | "Uploading photos…"
  | "Verifying photo…"
  | "Verifying photos…";

export type PendingUploadItem = {
  key: string;
  kind: PhotoUploadKind;
  file: File;
};

type PreparedUpload = {
  body: Blob;
  contentType: Awaited<ReturnType<typeof preparePhoto>>["contentType"];
};

export type CachedUploadState = {
  kind: PhotoUploadKind;
  requestId: string;
  prepared?: PreparedUpload;
  reservation?: MediaUploadReservation;
  attemptedPut: boolean;
};

const prepareConcurrency = 3;
const putConcurrency = 4;

const errorStatusByCode: Record<string, number> = {
  IMAGE_TOO_LARGE: 413,
  UNSUPPORTED_IMAGE: 415,
  INVALID_IMAGE: 422,
  UPLOAD_EXPIRED: 410,
  UPLOAD_NOT_RECEIVED: 409,
  UPLOAD_LIMIT_REACHED: 409,
  UPLOAD_FAILED: 503,
  MEDIA_UNAVAILABLE: 503,
};

function phaseLabel(
  action: "Preparing" | "Uploading" | "Verifying",
  count: number,
): PhotoUploadPhase {
  const noun = count > 1 ? "photos…" : "photo…";
  return `${action} ${noun}` as PhotoUploadPhase;
}

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (nextIndex < items.length) {
      const index = nextIndex++;
      results[index] = await worker(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

async function sendFile(
  reservation: MediaUploadReservation,
  body: Blob,
  signal: AbortSignal,
  onStart: () => void,
) {
  onStart();
  try {
    await fetch(reservation.putUrl, {
      method: "PUT",
      body,
      headers: reservation.headers,
      credentials: "omit",
      redirect: "error",
      signal,
    });
  } catch {
    signal.throwIfAborted();
  }
  // Completion checks R2 after any PUT response, including lost responses or retries.
}

function resetState(state: CachedUploadState) {
  state.reservation = undefined;
  state.requestId = crypto.randomUUID();
  state.attemptedPut = false;
}

function uploadError(problem: unknown): Error {
  if (problem instanceof DOMException && problem.name === "AbortError") return problem;
  if (problem instanceof ApiError) {
    if (problem.status < 500 || problem.code === "UPLOADS_DISABLED") return problem;
  }
  return new ApiError(503, "MEDIA_UNAVAILABLE");
}

function errorForFailureCode(code: string) {
  return new ApiError(errorStatusByCode[code] ?? 503, code);
}

export async function runMediaUploadBatch(
  items: readonly PendingUploadItem[],
  cache: WeakMap<File, CachedUploadState>,
  signal: AbortSignal,
  onPhase: (phase: PhotoUploadPhase) => void,
  onItemReady: (key: string, view: MediaView) => void,
) {
  if (!items.length) return;

  function stateFor(item: PendingUploadItem): CachedUploadState {
    const existing = cache.get(item.file);
    if (existing && existing.kind === item.kind) return existing;
    const created: CachedUploadState = {
      kind: item.kind,
      requestId: crypto.randomUUID(),
      attemptedPut: false,
    };
    cache.set(item.file, created);
    return created;
  }

  try {
    const states = items.map(stateFor);
    if (states.some((state) => !state.prepared)) {
      onPhase(phaseLabel("Preparing", items.length));
      await mapWithConcurrency(items, prepareConcurrency, async (item, index) => {
        const state = states[index];
        state.prepared ??= await preparePhoto(item.file, item.kind !== "selfie", signal);
      });
    }

    async function sendReserveRequest(toReserve: number[]) {
      const { uploads } = await reserveMediaUploads(
        toReserve.map((index) => {
          const state = states[index];
          const prepared = state.prepared;
          if (!prepared) throw new Error("Missing prepared photo");
          return {
            requestId: state.requestId,
            kind: state.kind,
            contentType: prepared.contentType,
            sizeBytes: prepared.body.size,
          };
        }),
        signal,
      );
      const byRequestId = new Map(uploads.map((entry) => [entry.requestId, entry] as const));
      for (const index of toReserve) {
        const reservation = byRequestId.get(states[index].requestId);
        if (!reservation) throw new ApiError(503, "MEDIA_UNAVAILABLE");
        states[index].reservation = reservation;
      }
    }

    async function reserveMissing(targetIndices: number[]) {
      const toReserve = targetIndices.filter((index) => !states[index].reservation);
      if (!toReserve.length) return;
      try {
        await sendReserveRequest(toReserve);
      } catch (problem) {
        if (problem instanceof ApiError && problem.code === "UPLOAD_EXPIRED") {
          for (const index of toReserve) resetState(states[index]);
          await sendReserveRequest(toReserve);
          return;
        }
        throw problem;
      }
    }

    async function uploadAndComplete(targetIndices: number[], forcePut = false) {
      if (!targetIndices.length) return;
      await reserveMissing(targetIndices);

      const toPut = targetIndices.filter((index) => forcePut || !states[index].attemptedPut);
      if (toPut.length) {
        onPhase(phaseLabel("Uploading", toPut.length));
        await mapWithConcurrency(toPut, putConcurrency, async (index) => {
          const state = states[index];
          if (!state.reservation || !state.prepared) throw new Error("Upload state incomplete");
          await sendFile(state.reservation, state.prepared.body, signal, () => {
            state.attemptedPut = true;
          });
        });
      }

      onPhase(phaseLabel("Verifying", targetIndices.length));
      const { items: completed } = await completeMediaUploads(
        targetIndices.map((index) => {
          const uploadId = states[index].reservation?.uploadId;
          if (!uploadId) throw new Error("Missing uploadId");
          return uploadId;
        }),
        signal,
      );

      const byUploadId = new Map(completed.map((entry) => [entry.uploadId, entry] as const));
      const notReceived: number[] = [];
      const expired: number[] = [];
      let firstFailureCode: string | undefined;

      for (const index of targetIndices) {
        const uploadId = states[index].reservation?.uploadId;
        const result = uploadId ? byUploadId.get(uploadId) : undefined;
        if (!result) {
          firstFailureCode ??= "MEDIA_UNAVAILABLE";
          continue;
        }
        if (result.state !== "failed") {
          cache.delete(items[index].file);
          onItemReady(items[index].key, result.view);
          continue;
        }
        if (result.code === "UPLOAD_NOT_RECEIVED") {
          notReceived.push(index);
        } else if (result.code === "UPLOAD_EXPIRED") {
          resetState(states[index]);
          expired.push(index);
        } else {
          if (result.code === "UPLOAD_FAILED" || result.code === "INVALID_IMAGE") {
            resetState(states[index]);
          }
          firstFailureCode ??= result.code;
        }
      }

      return { notReceived, expired, firstFailureCode };
    }

    let pendingIndices = items.map((_, index) => index);
    for (let attempt = 0; attempt < 2 && pendingIndices.length > 0; attempt++) {
      const outcome = await uploadAndComplete(pendingIndices, attempt > 0);
      if (!outcome) break;
      if (outcome.firstFailureCode) {
        throw errorForFailureCode(outcome.firstFailureCode);
      }
      pendingIndices = [...outcome.notReceived, ...outcome.expired];
      if (pendingIndices.length === 0) return;
    }

    if (pendingIndices.length > 0) {
      throw errorForFailureCode(
        states[pendingIndices[0]].reservation ? "UPLOAD_NOT_RECEIVED" : "UPLOAD_EXPIRED",
      );
    }
  } catch (problem) {
    throw uploadError(problem);
  }
}
