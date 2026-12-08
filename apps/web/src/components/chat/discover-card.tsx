"use client";

import { ChevronDown, ChevronUp, Heart, X } from "lucide-react";
import Image from "next/image";
import { type PointerEvent, useEffect, useRef, useState, type WheelEvent } from "react";
import {
  genderLabels,
  intentionLabels,
  interestLabels,
} from "@/components/onboarding/onboarding-config";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Candidate, CandidatePhoto } from "./chat-api";

const swipeThreshold = 95;
const verticalThreshold = 65;

export type SwipeDirection = "left" | "right";

export function candidatePhotos(candidate: Candidate): CandidatePhoto[] {
  if (candidate.photos?.length) return candidate.photos;
  if (candidate.photoUrl) {
    return [{ url: candidate.photoUrl, expiresAt: candidate.photoExpiresAt ?? "" }];
  }
  return [];
}

function DiscoverPhoto({
  photo,
  alt,
  initial,
  onExpiredPhoto,
}: {
  photo?: CandidatePhoto;
  alt: string;
  initial: string;
  onExpiredPhoto: () => void;
}) {
  const [failedUrl, setFailedUrl] = useState<string>();
  const retriedUrl = useRef<string | undefined>(undefined);
  const showImage = Boolean(photo && failedUrl !== photo.url);

  return (
    <div className="relative grid size-full place-items-center overflow-hidden bg-primary/10 text-6xl font-semibold text-primary select-none">
      <span aria-hidden="true">{initial}</span>
      {showImage && photo && (
        <Image
          key={photo.url}
          src={photo.url}
          alt={alt}
          fill
          unoptimized
          draggable={false}
          referrerPolicy="no-referrer"
          onError={() => {
            const expired = Boolean(photo.expiresAt) && Date.parse(photo.expiresAt) <= Date.now();
            if (expired && retriedUrl.current !== photo.url) {
              retriedUrl.current = photo.url;
              onExpiredPhoto();
              return;
            }
            setFailedUrl(photo.url);
          }}
          className="object-cover object-[center_28%]"
        />
      )}
    </div>
  );
}

function ProfileDetailsSheet({
  candidate,
  photos,
  open,
  onClose,
  onSelectPhoto,
  onExpiredPhoto,
}: {
  candidate: Candidate;
  photos: CandidatePhoto[];
  open: boolean;
  onClose: () => void;
  onSelectPhoto: (index: number) => void;
  onExpiredPhoto: () => void;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const initial = candidate.name.trim()[0]?.toUpperCase() || "?";
  const subtitle = [
    candidate.gender ? genderLabels[candidate.gender] : null,
    candidate.relationshipIntention ? intentionLabels[candidate.relationshipIntention] : null,
  ]
    .filter(Boolean)
    .join(" · ");

  function handleSheetWheel(event: WheelEvent<HTMLDivElement>) {
    const scroller = scrollerRef.current;
    if (scroller && scroller.scrollTop <= 0 && event.deltaY < -20) {
      event.preventDefault();
      onClose();
    }
  }

  return (
    <div
      onPointerDown={(event) => event.stopPropagation()}
      onWheel={handleSheetWheel}
      aria-hidden={!open}
      className={cn(
        "absolute inset-0 z-30 flex flex-col bg-card text-card-foreground transition-transform duration-300 ease-out motion-reduce:transition-none",
        open ? "translate-y-0" : "pointer-events-none translate-y-full",
      )}
    >
      <div className="flex shrink-0 items-center justify-between gap-3 border-b px-4 py-3">
        <div className="min-w-0">
          <h3 className="truncate text-lg font-semibold leading-tight">
            {candidate.name}, {candidate.age}
          </h3>
          {subtitle && <p className="truncate text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Back to photo"
          title="Back to photo"
          tabIndex={open ? 0 : -1}
          onClick={onClose}
          className="size-9 shrink-0 rounded-full"
        >
          <ChevronDown className="size-5" aria-hidden="true" />
        </Button>
      </div>

      <div ref={scrollerRef} className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
        <section>
          <h4 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            About
          </h4>
          <p className="mt-1.5 text-sm leading-relaxed whitespace-pre-wrap break-words">
            {candidate.bio || "No bio added yet."}
          </p>
        </section>

        {candidate.interests && candidate.interests.length > 0 && (
          <section>
            <h4 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              Interests
            </h4>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {candidate.interests.map((interest) => (
                <li
                  key={interest}
                  className="rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary dark:bg-primary/20 dark:text-foreground"
                >
                  {interestLabels[interest]}
                </li>
              ))}
            </ul>
          </section>
        )}

        {photos.length > 0 && (
          <section>
            <h4 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              Photos ({photos.length})
            </h4>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {photos.map((photo, index) => (
                <button
                  key={photo.url}
                  type="button"
                  tabIndex={open ? 0 : -1}
                  aria-label={`View photo ${index + 1}`}
                  onClick={() => onSelectPhoto(index)}
                  className="relative aspect-[3/4] cursor-pointer overflow-hidden rounded-xl border bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <DiscoverPhoto
                    photo={photo}
                    alt={`${candidate.name} photo ${index + 1}`}
                    initial={initial}
                    onExpiredPhoto={onExpiredPhoto}
                  />
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

export function DiscoverCard({
  candidate,
  nextCandidate,
  onSwipe,
  onExpiredPhoto,
}: {
  candidate: Candidate;
  nextCandidate?: Candidate;
  onSwipe: (direction: SwipeDirection) => void;
  onExpiredPhoto: () => void;
}) {
  const photos = candidatePhotos(candidate);
  const nextPhotos = nextCandidate ? candidatePhotos(nextCandidate) : [];
  const initial = candidate.name.trim()[0]?.toUpperCase() || "?";
  const nextInitial = nextCandidate?.name.trim()[0]?.toUpperCase() || "?";

  const [photoIndex, setPhotoIndex] = useState(0);
  const [profileOpen, setProfileOpen] = useState(false);
  const [drag, setDrag] = useState({ x: 0, y: 0, active: false });
  const [exitDirection, setExitDirection] = useState<SwipeDirection | null>(null);

  const pointerRef = useRef<{
    id: number;
    startX: number;
    startY: number;
    moved: boolean;
    captured: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);
  const exitTimerRef = useRef<number | undefined>(undefined);
  const activePhoto = photos[photoIndex] ?? photos[0];

  useEffect(() => () => window.clearTimeout(exitTimerRef.current), []);

  function triggerSwipe(direction: SwipeDirection) {
    if (exitDirection) return;
    setProfileOpen(false);
    setDrag({ x: 0, y: 0, active: false });
    setExitDirection(direction);
    exitTimerRef.current = window.setTimeout(() => {
      onSwipe(direction);
    }, 220);
  }

  function stepPhoto(delta: -1 | 1) {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (photos.length <= 1) return;
    setPhotoIndex((previous) => (previous + delta + photos.length) % photos.length);
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (profileOpen || exitDirection || event.button > 0) return;
    suppressClickRef.current = false;
    pointerRef.current = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      captured: false,
    };
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const pointer = pointerRef.current;
    if (!pointer || pointer.id !== event.pointerId) return;
    const dx = event.clientX - pointer.startX;
    const dy = event.clientY - pointer.startY;
    if (!pointer.moved && Math.hypot(dx, dy) > 6) {
      pointer.moved = true;
      suppressClickRef.current = true;
    }
    if (!pointer.moved) return;
    if (!pointer.captured) {
      event.currentTarget.setPointerCapture(event.pointerId);
      pointer.captured = true;
    }
    if (dy < -45 && Math.abs(dy) > Math.abs(dx) * 1.4) {
      setDrag({ x: 0, y: dy * 0.2, active: true });
      return;
    }
    setDrag({ x: dx, y: dy * 0.25, active: true });
  }

  function handlePointerEnd(event: PointerEvent<HTMLDivElement>) {
    const pointer = pointerRef.current;
    if (!pointer || pointer.id !== event.pointerId) return;
    const dx = event.clientX - pointer.startX;
    const dy = event.clientY - pointer.startY;
    if (pointer.captured && event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    pointerRef.current = null;

    if (pointer.moved) {
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 40);
    }

    if (dy < -verticalThreshold && Math.abs(dy) > Math.abs(dx) * 1.2) {
      setDrag({ x: 0, y: 0, active: false });
      setProfileOpen(true);
      return;
    }
    if (dx > swipeThreshold) {
      triggerSwipe("right");
      return;
    }
    if (dx < -swipeThreshold) {
      triggerSwipe("left");
      return;
    }
    setDrag({ x: 0, y: 0, active: false });
  }

  function handleWheel(event: WheelEvent<HTMLDivElement>) {
    if (profileOpen || exitDirection) return;
    if (Math.abs(event.deltaY) > 18) {
      event.preventDefault();
      setProfileOpen(true);
    }
  }

  const cardTransform = exitDirection
    ? `translateX(${exitDirection === "right" ? 420 : -420}px) rotate(${exitDirection === "right" ? 16 : -16}deg)`
    : `translate(${drag.x}px, ${drag.y}px) rotate(${drag.x * 0.045}deg)`;

  const likeOpacity =
    exitDirection === "right" ? 1 : drag.x > 14 ? Math.min(1, drag.x / swipeThreshold) : 0;
  const passOpacity =
    exitDirection === "left"
      ? 1
      : drag.x < -14
        ? Math.min(1, Math.abs(drag.x) / swipeThreshold)
        : 0;

  return (
    <div className="mx-auto flex w-full max-w-[370px] flex-col items-center">
      <div className="relative h-[min(31rem,calc(100dvh-14.5rem))] w-full select-none lg:h-[min(33.5rem,calc(100dvh-9rem))]">
        {nextCandidate && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-2.5 top-2.5 bottom-0 translate-y-2 scale-[0.97] overflow-hidden rounded-3xl border bg-card opacity-60"
          >
            <DiscoverPhoto
              photo={nextPhotos[0]}
              alt=""
              initial={nextInitial}
              onExpiredPhoto={onExpiredPhoto}
            />
          </div>
        )}

        <section
          aria-label={`${candidate.name}, ${candidate.age}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          onWheel={handleWheel}
          onKeyDown={(event) => {
            if (profileOpen && event.key === "Escape") setProfileOpen(false);
          }}
          style={{
            transform: cardTransform,
            opacity: exitDirection ? 0 : 1,
          }}
          className={cn(
            "relative size-full touch-none overflow-hidden rounded-3xl border bg-card shadow-xl",
            !profileOpen && "cursor-grab active:cursor-grabbing",
            !drag.active &&
              "transition-[transform,opacity] duration-200 ease-out motion-reduce:transition-none",
          )}
        >
          <DiscoverPhoto
            photo={activePhoto}
            alt={`${candidate.name}, ${candidate.age}`}
            initial={initial}
            onExpiredPhoto={onExpiredPhoto}
          />

          {photos.length > 1 && (
            <>
              <div className="pointer-events-none absolute inset-x-0 top-0 z-10 bg-gradient-to-b from-black/45 to-transparent p-3.5">
                <div className="flex gap-1.5">
                  {photos.map((photo, index) => (
                    <span
                      key={photo.url}
                      className={cn(
                        "h-1 flex-1 rounded-full transition-colors",
                        index === photoIndex ? "bg-white" : "bg-white/35",
                      )}
                    />
                  ))}
                </div>
              </div>

              <div className="absolute inset-x-0 top-0 bottom-20 z-10 grid grid-cols-2">
                <button
                  type="button"
                  aria-label="Previous photo"
                  onClick={() => stepPhoto(-1)}
                  className="cursor-pointer focus:outline-none"
                />
                <button
                  type="button"
                  aria-label="Next photo"
                  onClick={() => stepPhoto(1)}
                  className="cursor-pointer focus:outline-none"
                />
              </div>
            </>
          )}

          <div
            aria-hidden="true"
            style={{ opacity: likeOpacity }}
            className="pointer-events-none absolute top-10 left-5 z-20 -rotate-12 rounded-xl border-4 border-emerald-400 bg-black/25 px-3.5 py-1 text-xl font-extrabold tracking-widest text-emerald-300 backdrop-blur-xs"
          >
            LIKE
          </div>
          <div
            aria-hidden="true"
            style={{ opacity: passOpacity }}
            className="pointer-events-none absolute top-10 right-5 z-20 rotate-12 rounded-xl border-4 border-rose-400 bg-black/25 px-3.5 py-1 text-xl font-extrabold tracking-widest text-rose-300 backdrop-blur-xs"
          >
            PASS
          </div>

          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between gap-3 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-4 pt-16 text-white">
            <h2 className="min-w-0 truncate text-3xl font-bold tracking-tight drop-shadow-xs">
              {candidate.name}, <span className="font-medium">{candidate.age}</span>
            </h2>
            <button
              type="button"
              aria-label="Open full profile"
              title="Open full profile"
              onPointerDown={(event) => event.stopPropagation()}
              onClick={() => setProfileOpen(true)}
              className="pointer-events-auto grid size-10 shrink-0 cursor-pointer place-items-center rounded-full bg-white/20 text-white backdrop-blur-md transition hover:bg-white/30 focus-visible:outline-2 focus-visible:outline-white"
            >
              <ChevronUp className="size-5" aria-hidden="true" />
            </button>
          </div>

          <ProfileDetailsSheet
            candidate={candidate}
            photos={photos}
            open={profileOpen}
            onClose={() => setProfileOpen(false)}
            onSelectPhoto={(index) => {
              setPhotoIndex(index);
              setProfileOpen(false);
            }}
            onExpiredPhoto={onExpiredPhoto}
          />
        </section>
      </div>

      <div className="flex items-center justify-center gap-6 pt-4">
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Pass"
          title="Pass"
          disabled={Boolean(exitDirection)}
          onClick={() => triggerSwipe("left")}
          className="size-15 rounded-full border-border bg-card text-rose-500 shadow-md transition hover:scale-105 hover:bg-card hover:text-rose-500 active:scale-95"
        >
          <X className="size-7" aria-hidden="true" />
        </Button>
        <Button
          type="button"
          size="icon"
          aria-label="Like"
          title="Like"
          disabled={Boolean(exitDirection)}
          onClick={() => triggerSwipe("right")}
          className="size-15 rounded-full bg-primary text-primary-foreground shadow-lg transition hover:scale-105 hover:bg-primary/90 active:scale-95"
        >
          <Heart className="size-7 fill-current" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
