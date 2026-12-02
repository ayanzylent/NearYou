import { Eye, LockKeyhole, Pencil } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { ProfileStep } from "./onboarding-config";
import {
  ageInIndia,
  genderLabels,
  intentionLabels,
  interestLabels,
  type ProfilePreview,
} from "./onboarding-draft";
import { ProfilePhoto } from "./onboarding-media";

const birthDateFormat = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "long",
  timeZone: "UTC",
});

function ReviewSection({
  title,
  step,
  onEdit,
  children,
}: {
  title: string;
  step: ProfileStep;
  onEdit?: (step: ProfileStep) => void;
  children: ReactNode;
}) {
  return (
    <section className="border-t border-border py-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3">
        <h2 className="min-w-0 text-base font-medium wrap-anywhere">{title}</h2>
        {onEdit && (
          <Button
            type="button"
            aria-label={`Edit ${title.toLowerCase()}`}
            variant="ghost"
            className="min-h-11"
            onClick={() => onEdit(step)}
          >
            <Pencil aria-hidden="true" />
            Edit
          </Button>
        )}
      </div>
      {children}
    </section>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-x-4 gap-y-1 [@container(min-width:21rem)]:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <dt className="min-w-0 wrap-anywhere text-muted-foreground">{label}</dt>
      <dd className="min-w-0 wrap-anywhere">{children}</dd>
    </div>
  );
}

export function ProfileReview({
  profile,
  onEdit,
}: {
  profile: ProfilePreview;
  onEdit?: (step: ProfileStep) => void;
}) {
  const { preferences, profilePicture, media } = profile;
  return (
    <div className="@container">
      <div className="mb-5 flex items-center gap-4 [@container(max-width:12rem)]:flex-col [@container(max-width:12rem)]:items-start">
        {profilePicture && (
          <div className="relative h-[73px] w-[65px] shrink-0 overflow-hidden rounded-lg bg-muted">
            <ProfilePhoto photo={profilePicture} alt="Main profile photo" />
          </div>
        )}
        <p className="min-w-0 text-2xl font-medium tracking-tight wrap-anywhere">
          {profile.name.trim()}, {ageInIndia(profile.dateOfBirth)}
        </p>
      </div>
      <ReviewSection title="Your details" step="details" onEdit={onEdit}>
        <dl className="flex flex-col gap-3">
          <Detail label="Name">{profile.name.trim()}</Detail>
          <Detail label="Date of birth">
            {birthDateFormat.format(new Date(`${profile.dateOfBirth}T00:00:00.000Z`))}
          </Detail>
          <Detail label="Gender">{profile.gender && genderLabels[profile.gender]}</Detail>
        </dl>
      </ReviewSection>
      <ReviewSection title="Dating preferences and about you" step="preferences" onEdit={onEdit}>
        <dl className="flex flex-col gap-3">
          <Detail label="Who you want to date">
            {preferences.genders.map((gender) => genderLabels[gender]).join(", ")}
          </Detail>
          <Detail label="Preferred age range">
            {preferences.ageRange.min}–{preferences.ageRange.max}
          </Detail>
          {profile.relationshipIntention && (
            <Detail label="Relationship intention">
              {intentionLabels[profile.relationshipIntention]}
            </Detail>
          )}
          {profile.bio.trim() && (
            <Detail label="Bio">
              <span className="whitespace-pre-wrap">{profile.bio.trim()}</span>
            </Detail>
          )}
          {profile.interests.length > 0 && (
            <Detail label="Interests">
              {profile.interests.map((interest) => interestLabels[interest]).join(", ")}
            </Detail>
          )}
        </dl>
      </ReviewSection>
      <ReviewSection title="Profile photos" step="photo" onEdit={onEdit}>
        <p className="text-sm text-muted-foreground">
          Main photo and {media.length} {media.length === 1 ? "gallery photo" : "gallery photos"}
        </p>
        {media.length > 0 && (
          <ul className="mt-3 grid grid-cols-3 gap-2">
            {media.map((photo, index) => (
              <li
                className="relative aspect-square overflow-hidden rounded-lg bg-muted"
                key={photo.id}
              >
                <ProfilePhoto photo={photo} alt={`Gallery photo ${index + 1}`} />
              </li>
            ))}
          </ul>
        )}
      </ReviewSection>
      <ReviewSection title="Private verification" step="verification" onEdit={onEdit}>
        {profile.hasVerificationSelfie && (
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <LockKeyhole className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            Private selfie added · Moderator review only
          </p>
        )}
      </ReviewSection>
    </div>
  );
}

export function SubmissionPreview({
  profile,
  onBack,
  onSubmit,
  pending,
  disabled,
}: {
  profile: ProfilePreview;
  onBack: () => void;
  onSubmit: () => void;
  pending: boolean;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-col items-center gap-4 pb-8 text-center">
      <div className="grid size-16 place-items-center rounded-full bg-primary/10 text-primary">
        <Eye className="size-7" aria-hidden="true" />
      </div>
      <Badge variant="outline" className="uppercase tracking-widest text-primary">
        Ready for review
      </Badge>
      <h1 tabIndex={-1} className="text-[1.75rem] font-semibold tracking-tight focus:outline-none">
        Your submission preview
      </h1>
      <p className="max-w-[27ch] text-muted-foreground">
        See the profile details you prepared for moderator review.
      </p>
      <Dialog>
        <DialogTrigger asChild>
          <Button variant="outline" className="h-auto min-h-11 w-full py-2 whitespace-normal">
            View profile details
          </Button>
        </DialogTrigger>
        <DialogContent className="max-h-[calc(100dvh-32px)] max-w-[calc(100%-32px)] grid-cols-[minmax(0,1fr)] overflow-y-auto p-[20px] text-base sm:max-w-[480px] [&_[data-slot=dialog-close]]:top-[12px] [&_[data-slot=dialog-close]]:right-[12px] [&_[data-slot=dialog-close]]:size-[44px]">
          <DialogHeader className="pr-[44px]">
            <DialogTitle className="text-xl leading-tight wrap-anywhere">
              Profile details
            </DialogTitle>
            <DialogDescription>Read-only preview of your profile.</DialogDescription>
          </DialogHeader>
          <ProfileReview profile={profile} />
        </DialogContent>
      </Dialog>
      <Button
        type="button"
        size="lg"
        className="h-auto min-h-11 w-full py-2 whitespace-normal"
        disabled={pending || disabled}
        onClick={onSubmit}
      >
        {pending ? "Submitting…" : "Submit for review"}
      </Button>
      <Button
        type="button"
        variant="ghost"
        className="h-auto min-h-11 whitespace-normal"
        disabled={pending || disabled}
        onClick={onBack}
      >
        Back to review
      </Button>
    </div>
  );
}
