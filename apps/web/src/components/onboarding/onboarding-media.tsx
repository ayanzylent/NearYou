"use client";

import { ImagePlus, X } from "lucide-react";
import Image from "next/image";
import { type ChangeEvent, type RefObject, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { maxGalleryImages, type StepErrors, useOnboardingDraft } from "./onboarding-draft";
import { FieldError, RequiredMark } from "./onboarding-fields";

const maxImageBytes = 8 * 1024 * 1024;
const maxImagePixels = 25_000_000;
const imageAccept = "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp";
const formatHint = "JPEG, PNG, or WebP · Up to 8 MiB each";
let nextGalleryPhotoId = 0;

async function photoError(file: File) {
  if (file.size > maxImageBytes) return "Choose a photo no larger than 8 MiB.";
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const jpeg = [0xff, 0xd8, 0xff].every((byte, index) => bytes[index] === byte);
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every(
    (byte, index) => bytes[index] === byte,
  );
  const webp =
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8)) === "WEBP";
  if (!jpeg && !png && !webp) return "Choose a JPEG, PNG, or WebP photo.";

  const url = URL.createObjectURL(file);
  try {
    const image = new window.Image();
    image.src = url;
    await image.decode();
    if (image.naturalWidth * image.naturalHeight > maxImagePixels) {
      return "Choose a photo with a resolution of 25 megapixels or less.";
    }
  } catch {
    return "This photo couldn’t be opened. Choose another one.";
  } finally {
    URL.revokeObjectURL(url);
  }
}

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

function PhotoTile({
  label,
  emptyText,
  photo,
  portrait = false,
  onSelect,
  onSelectionError,
  error,
  remaining,
  triggerRef,
}: {
  label: string;
  emptyText?: string;
  photo?: { file: File; alt: string; removeLabel: string; onRemove: () => void };
  portrait?: boolean;
  onSelect: (files: File[]) => void;
  onSelectionError?: (message: string) => void;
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

  useEffect(() => () => pending.current?.abort(), []);

  async function selectPhotos(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (selected.length === 0 || pending.current) return;

    const request = new AbortController();
    pending.current = request;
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
            <PhotoPreview file={photo.file} alt={photo.alt} />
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
              pending.current?.abort();
              pending.current = null;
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

export function PhotoFields({ errors }: { errors: StepErrors }) {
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
                  file: profilePicture,
                  alt: "Your main profile photo",
                  removeLabel: "Remove main profile photo",
                  onRemove: () => update({ profilePicture: null }),
                }
              : undefined
          }
          error={errors.profilePicture}
          onSelect={([file]) => update({ profilePicture: file })}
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
          {media.map(({ id, file }, index) => (
            <li className="min-w-0" key={id}>
              <PhotoTile
                label={`Replace gallery photo ${index + 1}`}
                photo={{
                  file,
                  alt: `Gallery photo ${index + 1}`,
                  removeLabel: `Remove gallery photo ${index + 1}`,
                  onRemove: () => {
                    setGalleryAddError("");
                    update((current) => ({
                      media: current.media.filter((photo) => photo.id !== id),
                    }));
                    requestAnimationFrame(() => galleryAddTile.current?.focus());
                  },
                }}
                onSelect={([file]) =>
                  update((current) => ({
                    media: current.media.map((photo) => (photo.id === id ? { id, file } : photo)),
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
                remaining={remaining}
                triggerRef={galleryAddTile}
                onSelectionError={setGalleryAddError}
                onSelect={(files) => {
                  const photos = files.map((file) => ({ id: ++nextGalleryPhotoId, file }));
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
