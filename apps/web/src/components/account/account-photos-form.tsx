"use client";

import { profileConstants } from "@nearyou/constants";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { useMemberSession } from "@/components/chat/member-session";
import type { MediaView } from "@/components/onboarding/onboarding-api";
import {
  type OnboardingDraft,
  type StepErrors,
  savedPhoto,
  useOnboardingDraft,
  validatePhotoFields,
} from "@/components/onboarding/onboarding-draft";
import { PhotoFields } from "@/components/onboarding/onboarding-media";
import {
  type CachedUploadState,
  type PendingUploadItem,
  type PhotoUploadPhase,
  runMediaUploadBatch,
} from "@/components/onboarding/onboarding-upload";
import { ApiError } from "@/lib/member-api";
import { type AccountSnapshot, saveAccountPhotos } from "./account-api";
import { describeAccountProblem, EditSaveBar, type SaveProblem } from "./account-edit-shared";
import { useAccount } from "./account-provider";

export function hasPhotoChanges(draft: OnboardingDraft, saved: AccountSnapshot) {
  const profile = draft.profilePicture;
  if (!profile || profile.file || profile.savedId !== saved.profilePicture?.id) {
    return true;
  }
  if (draft.media.length !== saved.media.length) return true;
  return draft.media.some(
    (item, index) => Boolean(item.file) || item.savedId !== saved.media[index]?.id,
  );
}

export function AccountPhotosForm({
  onSavingChange,
}: {
  onSavingChange: (saving: boolean) => void;
}) {
  const { snapshot, setSnapshot, reload } = useAccount();
  const { draft, update } = useOnboardingDraft();
  const { refresh: refreshMemberSession } = useMemberSession();
  const savedRef = useRef(snapshot);
  savedRef.current = snapshot;
  const busy = useRef(false);

  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(0);
  const [uploadPhase, setUploadPhase] = useState<PhotoUploadPhase>();
  const [problem, setProblem] = useState<SaveProblem>();
  const [notice, setNotice] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const uploadCache = useRef(new WeakMap<File, CachedUploadState>());
  const uploadOperation = useRef<AbortController | undefined>(undefined);

  useEffect(() => {
    onSavingChange(saving);
  }, [saving, onSavingChange]);

  useEffect(() => {
    const abortUpload = () => uploadOperation.current?.abort();
    window.addEventListener("pagehide", abortUpload);
    return () => {
      window.removeEventListener("pagehide", abortUpload);
      abortUpload();
    };
  }, []);

  const markPhotoValidation = useCallback((active: boolean) => {
    setChecking((count) => count + (active ? 1 : -1));
  }, []);

  const errors: StepErrors = attempted ? validatePhotoFields(draft) : {};
  const dirty = hasPhotoChanges(draft, snapshot);
  const reloadRequired = Boolean(problem?.reload);

  async function uploadBatch(
    items: PendingUploadItem[],
    onItemReady: (key: string, view: MediaView) => void,
  ) {
    if (!items.length) return;
    const controller = new AbortController();
    uploadOperation.current = controller;
    try {
      await runMediaUploadBatch(
        items,
        uploadCache.current,
        controller.signal,
        setUploadPhase,
        onItemReady,
      );
    } finally {
      uploadOperation.current = undefined;
      setUploadPhase(undefined);
    }
  }

  async function savePhotos(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || reloadRequired || checking > 0) return;

    const currentErrors = validatePhotoFields(draft);
    if (Object.keys(currentErrors).length > 0) {
      setAttempted(true);
      setNotice("");
      requestAnimationFrame(() =>
        formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      );
      return;
    }
    if (!draft.profilePicture) return;

    busy.current = true;
    setSaving(true);
    setProblem(undefined);
    setNotice("");
    try {
      const pending: PendingUploadItem[] = [];
      let profilePictureId = draft.profilePicture.savedId;
      if (draft.profilePicture.file) {
        pending.push({ key: "profile", kind: "profile", file: draft.profilePicture.file });
      }

      const galleryIds = new Map<string, string>();
      for (const photo of draft.media) {
        if (photo.file) {
          pending.push({ key: photo.id, kind: "gallery", file: photo.file });
        } else if (photo.savedId) {
          galleryIds.set(photo.id, photo.savedId);
        }
      }

      await uploadBatch(pending, (key, view) => {
        if (key === "profile") {
          profilePictureId = view.id;
          update({ profilePicture: savedPhoto(view) });
        } else {
          galleryIds.set(key, view.id);
          update((current) => ({
            media: current.media.map((entry) => (entry.id === key ? savedPhoto(view) : entry)),
          }));
        }
      });

      if (!profilePictureId) throw new ApiError(503, "MEDIA_UNAVAILABLE");
      const nextMediaIds = draft.media.map((photo) => {
        const id = galleryIds.get(photo.id);
        if (!id) throw new ApiError(503, "MEDIA_UNAVAILABLE");
        return id;
      });

      const next = await saveAccountPhotos(savedRef.current.revision, {
        profilePicture: profilePictureId,
        media: nextMediaIds,
      });
      savedRef.current = next;
      setSnapshot(next);
      update({
        profilePicture: next.profilePicture ? savedPhoto(next.profilePicture) : null,
        media: next.media.map(savedPhoto),
      });
      setAttempted(false);
      setNotice("Photos saved.");
      refreshMemberSession();
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setProblem(describeAccountProblem(error));
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => void savePhotos(event)}
      className="@container flex flex-col gap-6"
    >
      <div inert={saving || reloadRequired} aria-busy={saving} className="grid gap-4">
        <p className="text-sm text-muted-foreground">
          Choose a clear 1:1 main photo and up to {profileConstants.maxGalleryImages} gallery
          photos.
        </p>
        <PhotoFields errors={errors} onValidationChange={markPhotoValidation} />
      </div>

      <EditSaveBar
        submitLabel="Save photos"
        savingLabel="Saving…"
        saving={saving}
        disabled={saving || reloadRequired || checking > 0 || !dirty}
        problem={problem}
        statusMessage={uploadPhase ?? (!problem ? notice : undefined)}
        onReload={reload}
      />
    </form>
  );
}
