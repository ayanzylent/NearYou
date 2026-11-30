"use client";

import { profileConstants } from "@dating/constants";
import { ImagePlus, X } from "lucide-react";
import Image from "next/image";
import { type ChangeEvent, type RefObject, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { onboardingImage } from "./onboarding-api";
import { type OnboardingPhoto, type StepErrors, useOnboardingDraft } from "./onboarding-draft";
import { FieldError, RequiredMark } from "./onboarding-fields";
import { imageAccept, maxImageMiB, photoError } from "./onboarding-image";

const { maxGalleryImages } = profileConstants;
const formatHint = `JPEG, PNG, or WebP · Up to ${maxImageMiB} MiB each`;

export function PhotoPreview({ file, alt }: { file: File; alt: string }) {
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setPreview({ file, url });
    return () => URL.revokeObjectURL(url);
  }, [file]);

  if (preview?.file !== file) return null;
  return <Image src={preview.url} alt={alt} className="object-cover" fill unoptimized />;
}

export function ProfilePhoto({ photo, alt }: { photo: OnboardingPhoto; alt: string }) {
  if (photo.file) return <PhotoPreview file={photo.file} alt={alt} />;
  return (
    <Image
      src={onboardingImage(photo.savedId)}
      alt={alt}
      className="object-cover"
      fill
      unoptimized
    />
  );
}

function PhotoTile({
  label,
  emptyText,
  photo,
  portrait = false,
  onSelect,
  onSelectionError,
  onValidationChange,
  error,
  remaining,
  triggerRef,
}: {
  label: string;
  emptyText?: string;
  photo?: { value: OnboardingPhoto; alt: string; removeLabel: string; onRemove: () => void };
  portrait?: boolean;
  onSelect: (files: File[]) => void;
  onSelectionError?: (message: string) => void;
  onValidationChange: (active: boolean) => void;
  error?: string;
  remaining?: number;
  triggerRef?: RefObject<HTMLButtonElement | null>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const localTrigger = useRef<HTMLButtonElement>(null);
  const trigger = triggerRef ?? localTrigger;
  const pending = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const errorId = useId();
  const visibleError = message || error;

  useEffect(
    () => () => {
      if (!pending.current) return;
      pending.current.abort();
      pending.current = null;
      onValidationChange(false);
    },
    [onValidationChange],
  );

  async function selectPhotos(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (selected.length === 0 || pending.current) return;

    const request = new AbortController();
    pending.current = request;
    onValidationChange(true);
    setBusy(true);
    setMessage("");
    onSelectionError?.("");
    const photos: File[] = [];
    let selectionError = "";
    for (const file of selected) {
      if (photos.length === (remaining ?? 1)) {
        selectionError ||= "You can add up to six gallery photos.";
        break;
      }
      const problem = await photoError(file).catch(() => "This photo couldn’t be opened.");
      if (request.signal.aborted) return;
      if (problem) {
        selectionError ||= problem;
      } else {
        photos.push(file);
      }
    }
    pending.current = null;
    onValidationChange(false);
    setBusy(false);
    setMessage(selectionError);
    onSelectionError?.(selectionError);
    if (photos.length > 0) onSelect(photos);
  }

  return (
    <div className={cn("flex min-w-0 flex-col gap-2", portrait && "mx-auto w-[76%] max-w-[247px]")}>
      <input
        ref={input}
        type="file"
        accept={imageAccept}
        aria-label={label}
        multiple={remaining !== undefined}
        hidden
        onChange={selectPhotos}
      />
      <div className={cn("relative", portrait ? "aspect-[4/4.7]" : "aspect-square")}>
        <Button
          ref={trigger}
          type="button"
          variant="outline"
          className={cn(
            "absolute inset-0 size-full cursor-pointer overflow-hidden rounded-xl p-2 text-center whitespace-normal",
            !photo && "border-dashed",
          )}
          aria-label={label}
          aria-busy={busy}
          aria-invalid={Boolean(visibleError)}
          aria-describedby={visibleError ? errorId : undefined}
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          {photo ? (
            <ProfilePhoto photo={photo.value} alt={photo.alt} />
          ) : (
            <span className="flex min-w-0 flex-col items-center gap-2 text-muted-foreground">
              <ImagePlus className="size-6" aria-hidden="true" />
              {emptyText}
            </span>
          )}
          {busy && (
            <span className="absolute inset-x-0 bottom-0 bg-background/90 p-1 text-xs">
              Checking photos…
            </span>
          )}
        </Button>
        {photo && (
          <Button
            aria-label={photo.removeLabel}
            type="button"
            variant="outline"
            size="icon"
            className="absolute top-1 right-1 size-11 bg-background"
            onClick={() => {
              if (pending.current) {
                pending.current.abort();
                pending.current = null;
                onValidationChange(false);
              }
              setBusy(false);
              setMessage("");
              photo.onRemove();
              requestAnimationFrame(() => trigger.current?.focus());
            }}
          >
            <X aria-hidden="true" />
          </Button>
        )}
      </div>
      <FieldError id={errorId} message={visibleError} />
    </div>
  );
}

export function PhotoFields({
  errors,
  onValidationChange,
}: {
  errors: StepErrors;
  onValidationChange: (active: boolean) => void;
}) {
  const { draft, update } = useOnboardingDraft();
  const { profilePicture, media } = draft;
  const galleryAddTile = useRef<HTMLButtonElement>(null);
  const [galleryAddError, setGalleryAddError] = useState("");
  const remaining = maxGalleryImages - media.length;

  return (
    <div className="flex flex-col gap-7">
      <section className="flex flex-col gap-3" aria-labelledby="main-photo-heading">
        <h2 className="font-medium" id="main-photo-heading">
          Main profile photo
          <RequiredMark />
        </h2>
        <PhotoTile
          portrait
          label={profilePicture ? "Replace main profile photo" : "Add photo to profile"}
          emptyText="Add photo"
          photo={
            profilePicture
              ? {
                  value: profilePicture,
                  alt: "Your main profile photo",
                  removeLabel: "Remove main profile photo",
                  onRemove: () => update({ profilePicture: null }),
                }
              : undefined
          }
          error={errors.profilePicture}
          onValidationChange={onValidationChange}
          onSelect={([file]) => update({ profilePicture: { id: "profile", file } })}
        />
        <p className="text-sm text-muted-foreground">{formatHint}</p>
      </section>
      <section
        className="flex flex-col gap-3 border-t border-border pt-5"
        aria-labelledby="gallery-heading"
      >
        <div>
          <h2 className="font-medium" id="gallery-heading">
            Gallery photos <span className="font-normal text-muted-foreground">· Optional</span>
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {media.length} of {maxGalleryImages} photos · {formatHint}
          </p>
        </div>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {media.map((photo, index) => (
            <li className="min-w-0" key={photo.id}>
              <PhotoTile
                label={`Replace gallery photo ${index + 1}`}
                onValidationChange={onValidationChange}
                photo={{
                  value: photo,
                  alt: `Gallery photo ${index + 1}`,
                  removeLabel: `Remove gallery photo ${index + 1}`,
                  onRemove: () => {
                    setGalleryAddError("");
                    update((current) => ({
                      media: current.media.filter(({ id }) => id !== photo.id),
                    }));
                    requestAnimationFrame(() => galleryAddTile.current?.focus());
                  },
                }}
                onSelect={([file]) =>
                  update((current) => ({
                    media: current.media.map((entry) =>
                      entry.id === photo.id
                        ? { id: entry.id, savedId: entry.savedId, file }
                        : entry,
                    ),
                  }))
                }
              />
            </li>
          ))}
          {remaining > 0 && (
            <li className="min-w-0" key="add">
              <PhotoTile
                label="Add photos to gallery"
                emptyText="Add photos"
                onValidationChange={onValidationChange}
                remaining={remaining}
                triggerRef={galleryAddTile}
                onSelectionError={setGalleryAddError}
                onSelect={(files) => {
                  const photos = files.map((file) => ({ id: crypto.randomUUID(), file }));
                  update((current) => ({
                    media: [...current.media, ...photos].slice(0, maxGalleryImages),
                  }));
                }}
              />
            </li>
          )}
        </ul>
        {remaining === 0 && <FieldError id="gallery-selection-error" message={galleryAddError} />}
      </section>
    </div>
  );
}
