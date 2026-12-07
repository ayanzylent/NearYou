"use client";

import { type Interest, profileConstants } from "@nearyou/constants";
import {
  BookOpen,
  Cake,
  Camera,
  Dumbbell,
  Expand,
  Film,
  Gamepad2,
  Heart,
  type LucideIcon,
  Music,
  Palette,
  Pencil,
  Plane,
  Settings,
  Sparkles,
  Trees,
  Trophy,
  User,
  UtensilsCrossed,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  genderLabels,
  intentionLabels,
  interestLabels,
} from "@/components/onboarding/onboarding-config";
import {
  ageInIndia,
  type OnboardingPhoto,
  savedPhoto,
} from "@/components/onboarding/onboarding-draft";
import { ProfilePhoto } from "@/components/onboarding/onboarding-media";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { AccountSnapshot } from "./account-api";
import { useAccount } from "./account-provider";

const interestIcons = {
  music: Music,
  movies: Film,
  reading: BookOpen,
  cooking: UtensilsCrossed,
  travel: Plane,
  fitness: Dumbbell,
  sports: Trophy,
  outdoors: Trees,
  gaming: Gamepad2,
  photography: Camera,
  artAndCulture: Palette,
  dancing: Sparkles,
} as const satisfies Record<Interest, LucideIcon>;

const birthDateFormatter = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "long",
  timeZone: "UTC",
});

function formatBirthDate(dateOfBirth: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) return dateOfBirth;
  const parsed = new Date(`${dateOfBirth}T00:00:00.000Z`);
  return Number.isNaN(parsed.valueOf()) ? dateOfBirth : birthDateFormatter.format(parsed);
}

function summarizePreferredGenders(genders: AccountSnapshot["details"]["preferences"]["genders"]) {
  if (genders.length === Object.keys(genderLabels).length) return "Everyone";
  return genders.map((gender) => genderLabels[gender]).join(", ");
}

export function ProfileShowcase() {
  const { snapshot } = useAccount();
  const [preview, setPreview] = useState<{ photo: OnboardingPhoto; alt: string } | null>(null);
  const { details, profilePicture, media } = snapshot;
  const age = ageInIndia(details.dateOfBirth);
  const totalPhotos = (profilePicture ? 1 : 0) + media.length;
  const mainPhoto = profilePicture ? savedPhoto(profilePicture) : null;
  const galleryPhotos = media.map(savedPhoto);
  const initial = details.name.trim()[0]?.toUpperCase() || "?";

  return (
    <section
      aria-labelledby="profile-view-title"
      className="min-h-0 overflow-y-auto p-5 sm:p-6 lg:p-8"
    >
      <div className="mx-auto flex w-full max-w-[448px] flex-col gap-5 pb-8 min-[1024px]:max-w-[520px]">
        <header className="flex items-center justify-between gap-3">
          <h1 id="profile-view-title" className="text-[2rem]/tight font-semibold tracking-tight">
            Profile
            <span className="text-primary" aria-hidden="true">
              .
            </span>
          </h1>
          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/account/edit">
                <Pencil className="size-4" aria-hidden="true" />
                Edit
              </Link>
            </Button>
            <Button
              asChild
              variant="ghost"
              size="icon"
              aria-label="Account settings"
              title="Account settings"
            >
              <Link href="/account/settings">
                <Settings className="size-5" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </header>

        <div className="relative mx-auto aspect-square w-full max-w-[300px] overflow-hidden rounded-3xl bg-primary/8">
          {mainPhoto ? (
            <button
              type="button"
              aria-label="View main profile photo"
              onClick={() => setPreview({ photo: mainPhoto, alt: `${details.name} main photo` })}
              className="group relative block size-full cursor-pointer focus-visible:outline-2 focus-visible:outline-ring"
            >
              <ProfilePhoto photo={mainPhoto} alt={`${details.name} profile photo`} />
              <span
                aria-hidden="true"
                className="absolute right-2.5 bottom-2.5 grid size-8 place-items-center rounded-full bg-background/80 text-foreground backdrop-blur-xs transition group-hover:scale-105"
              >
                <Expand className="size-4" />
              </span>
            </button>
          ) : (
            <div className="grid size-full place-items-center text-4xl font-semibold text-primary">
              {initial}
            </div>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <div className="text-center">
            <h2 className="text-2xl font-semibold tracking-tight wrap-anywhere">
              {details.name}
              {age !== null ? `, ${age}` : ""}
            </h2>

            <dl className="mt-2 flex flex-col items-center gap-1.5 text-sm text-muted-foreground">
              <div className="flex items-center gap-2">
                <dt className="sr-only">Date of birth</dt>
                <Cake className="size-4 shrink-0 text-primary" aria-hidden="true" />
                <dd>{formatBirthDate(details.dateOfBirth)}</dd>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
                <div className="flex items-center gap-2">
                  <dt className="sr-only">Gender</dt>
                  <User className="size-4 shrink-0 text-primary" aria-hidden="true" />
                  <dd>{genderLabels[details.gender]}</dd>
                </div>
                {details.relationshipIntention && (
                  <div className="flex items-center gap-2">
                    <dt className="sr-only">Relationship intention</dt>
                    <Heart className="size-4 shrink-0 text-primary" aria-hidden="true" />
                    <dd>{intentionLabels[details.relationshipIntention]}</dd>
                  </div>
                )}
              </div>
            </dl>
          </div>

          <dl className="grid grid-cols-3 divide-x divide-border border-y border-border py-3.5 text-center">
            <div className="px-2">
              <dd className="text-base font-semibold tabular-nums">{totalPhotos}</dd>
              <dt className="mt-0.5 text-xs text-muted-foreground">
                {totalPhotos === 1 ? "Photo" : "Photos"}
              </dt>
            </div>
            <div className="min-w-0 px-2">
              <dd className="truncate text-base font-semibold">
                {summarizePreferredGenders(details.preferences.genders)}
              </dd>
              <dt className="mt-0.5 text-xs text-muted-foreground">Interested in</dt>
            </div>
            <div className="px-2">
              <dd className="text-base font-semibold tabular-nums">
                {details.preferences.ageRange.min}–{details.preferences.ageRange.max}
              </dd>
              <dt className="mt-0.5 text-xs text-muted-foreground">Age range</dt>
            </div>
          </dl>
        </div>

        {details.interests.length > 0 && (
          <section aria-labelledby="profile-interests-heading" className="grid gap-2.5">
            <h3
              id="profile-interests-heading"
              className="text-xs font-medium tracking-wide text-muted-foreground uppercase"
            >
              Interests
            </h3>
            <ul className="flex flex-wrap gap-2">
              {details.interests.map((interest) => {
                const Icon = interestIcons[interest];
                return (
                  <li
                    key={interest}
                    className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3.5 py-1.5 text-sm font-medium text-primary dark:bg-primary/20 dark:text-foreground"
                  >
                    <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>{interestLabels[interest]}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <section
          aria-labelledby="profile-about-heading"
          className="grid gap-1.5 border-t border-border pt-5"
        >
          <h3 id="profile-about-heading" className="text-base font-semibold">
            About me
          </h3>
          {details.bio ? (
            <p className="text-sm leading-relaxed whitespace-pre-wrap break-words text-muted-foreground">
              {details.bio}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              No bio added yet.{" "}
              <Link
                href="/account/edit"
                className="font-medium text-primary underline underline-offset-4 hover:opacity-80"
              >
                Add one
              </Link>
            </p>
          )}
        </section>

        <section
          aria-labelledby="profile-gallery-heading"
          className="grid gap-3 border-t border-border pt-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <h3 id="profile-gallery-heading" className="text-base font-semibold">
                Gallery
              </h3>
              <span className="text-xs text-muted-foreground">
                {galleryPhotos.length} of {profileConstants.maxGalleryImages}
              </span>
            </div>
            <Link
              href="/account/edit#photos"
              className="text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              Edit photos
            </Link>
          </div>
          {galleryPhotos.length > 0 ? (
            <ul className="grid grid-cols-3 gap-2.5 sm:gap-3">
              {galleryPhotos.map((photo, index) => (
                <li key={photo.id} className="min-w-0">
                  <button
                    type="button"
                    aria-label={`View gallery photo ${index + 1}`}
                    onClick={() =>
                      setPreview({
                        photo,
                        alt: `${details.name} gallery photo ${index + 1}`,
                      })
                    }
                    className="group relative block aspect-square w-full cursor-pointer overflow-hidden rounded-xl bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <ProfilePhoto
                      photo={photo}
                      alt={`${details.name} gallery photo ${index + 1}`}
                    />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <Link
              href="/account/edit#photos"
              className="flex min-h-24 w-full flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-border p-4 text-sm text-muted-foreground transition hover:bg-muted/50"
            >
              <Camera className="size-5" aria-hidden="true" />
              <span>Add gallery photos</span>
            </Link>
          )}
        </section>

        <div className="grid grid-cols-2 gap-3">
          <Button asChild size="lg" className="min-h-11 rounded-full">
            <Link href="/account/edit">
              <Pencil className="size-4" aria-hidden="true" />
              Edit details
            </Link>
          </Button>
          <Button asChild variant="outline" size="lg" className="min-h-11 rounded-full">
            <Link href="/account/edit#photos">
              <Camera className="size-4" aria-hidden="true" />
              Edit photos
            </Link>
          </Button>
        </div>
      </div>

      <Dialog open={Boolean(preview)} onOpenChange={(open) => !open && setPreview(null)}>
        <DialogContent className="max-w-lg p-4 sm:p-5">
          {preview && (
            <>
              <DialogHeader className="sr-only">
                <DialogTitle>{preview.alt}</DialogTitle>
                <DialogDescription>Full-size profile photo preview.</DialogDescription>
              </DialogHeader>
              <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-muted">
                <ProfilePhoto photo={preview.photo} alt={preview.alt} />
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
