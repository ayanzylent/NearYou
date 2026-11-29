import { ApiError } from "@/lib/member-api";
import {
  completePhotoUpload,
  type PhotoUploadReservation,
  type PhotoUploadSlot,
  reservePhotoUpload,
} from "./onboarding-api";
import { preparePhoto } from "./onboarding-image";

export type PhotoUploadPhase = "Preparing photo…" | "Uploading photo…" | "Verifying photo…";

function hasCode(problem: unknown, code: string) {
  return problem instanceof ApiError && problem.code === code;
}

export function createPhotoUpload(
  revision: number,
  slot: PhotoUploadSlot,
  file: File,
  replace?: string,
) {
  let prepared: Awaited<ReturnType<typeof preparePhoto>> | undefined;
  let reservation: PhotoUploadReservation | undefined;
  let requestId = crypto.randomUUID();
  let attemptedPut = false;

  function resetReservation() {
    reservation = undefined;
    requestId = crypto.randomUUID();
    attemptedPut = false;
  }

  async function run(signal: AbortSignal, onPhase: (phase: PhotoUploadPhase) => void) {
    async function sendFile(grant: PhotoUploadReservation, body: Blob) {
      onPhase("Uploading photo…");
      attemptedPut = true;
      try {
        await fetch(grant.putUrl, {
          method: "PUT",
          body,
          headers: grant.headers,
          credentials: "omit",
          redirect: "error",
          signal,
        });
      } catch {
        signal.throwIfAborted();
      }
      // Completion checks R2 after any response, including a lost response or a replayed PUT.
    }

    async function resume() {
      if (!reservation) onPhase("Preparing photo…");
      prepared ??= await preparePhoto(file, slot !== "verification-selfie", signal);
      const { body, contentType } = prepared;
      reservation ??= await reservePhotoUpload(
        revision,
        { requestId, slot, replace, contentType, sizeBytes: body.size },
        signal,
      );
      const grant = reservation;
      if (!attemptedPut) await sendFile(grant, body);
      onPhase("Verifying photo…");
      try {
        return await completePhotoUpload(revision, grant.uploadId, signal);
      } catch (problem) {
        if (!hasCode(problem, "UPLOAD_NOT_RECEIVED")) throw problem;
        await sendFile(grant, body);
        onPhase("Verifying photo…");
        return completePhotoUpload(revision, grant.uploadId, signal);
      }
    }

    try {
      try {
        return await resume();
      } catch (problem) {
        if (!hasCode(problem, "UPLOAD_EXPIRED")) throw problem;
        resetReservation();
        return await resume();
      }
    } catch (problem) {
      signal.throwIfAborted();
      if (hasCode(problem, "UPLOAD_FAILED")) {
        resetReservation();
        throw problem;
      }
      if (problem instanceof ApiError && problem.status < 500) throw problem;
      if (hasCode(problem, "UPLOADS_DISABLED")) throw problem;
      throw new ApiError(503, "MEDIA_UNAVAILABLE");
    }
  }

  return { revision, slot, file, replace, run };
}
