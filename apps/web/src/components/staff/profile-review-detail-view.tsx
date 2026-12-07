"use client";

import type { Gender, Intention, Interest, ReviewStatus } from "@nearyou/constants";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { SessionErrorState, SessionLoadingState } from "@/components/auth/session-guard-state";
import {
  genderLabels,
  intentionLabels,
  interestLabels,
} from "@/components/onboarding/onboarding-config";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ReviewDecisionForm } from "./review-decision-form";
import { ReviewMediaGrid, type ReviewMediaView } from "./review-media-grid";
import { useStaffSession } from "./staff-gate";
import { useStaffQuery } from "./use-staff-query";

const decisionLabels = {
  pending: "Pending review",
  approved: "Approved",
  changes_requested: "Changes requested",
} as const satisfies Record<ReviewStatus, string>;

const decisionVariants = {
  pending: "secondary",
  approved: "default",
  changes_requested: "outline",
} as const satisfies Record<ReviewStatus, "secondary" | "default" | "outline">;

type ReviewDetails = {
  review: { status: ReviewStatus; reason?: string };
  profileId: string;
  name?: string;
  gender?: Gender;
  preferences?: { genders: Gender[]; ageRange: { min: number; max: number } };
  bio?: string;
  interests?: Interest[];
  relationshipIntention?: Intention;
  profilePicture?: ReviewMediaView;
  media: ReviewMediaView[];
  verificationSelfie?: ReviewMediaView;
};

export function ProfileReviewDetailView({ reviewId }: { reviewId: string }) {
  const user = useStaffSession();
  const validId = /^[a-f0-9]{24}$/.test(reviewId);
  const [notFound, setNotFound] = useState(!validId);
  const {
    data: profile,
    loading,
    error,
    reload,
  } = useStaffQuery<ReviewDetails>(validId ? `admin/reviews/${reviewId}` : null, (problem) => {
    if (problem.status === 404) {
      setNotFound(true);
      return true;
    }
    return false;
  });

  if (notFound) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Profile review not found</CardTitle>
          <CardDescription>
            This review submission could not be found or is no longer available.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline">
            <Link href="/staff/profile-reviews" prefetch={false}>
              Back to profile reviews
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (loading && !profile) return <SessionLoadingState />;
  if (error || !profile) {
    return <SessionErrorState message="Couldn’t load this profile review." onRetry={reload} />;
  }

  const { review, preferences } = profile;
  const details = [
    { label: "Status", value: decisionLabels[review.status] },
    { label: "Decision reason", value: review.reason },
    { label: "Name", value: profile.name },
    { label: "Gender", value: profile.gender && genderLabels[profile.gender] },
    {
      label: "Interested in",
      value: preferences?.genders.map((gender) => genderLabels[gender]).join(", "),
    },
    {
      label: "Preferred ages",
      value: preferences && `${preferences.ageRange.min}–${preferences.ageRange.max}`,
    },
    {
      label: "Looking for",
      value: profile.relationshipIntention && intentionLabels[profile.relationshipIntention],
    },
    {
      label: "Interests",
      value: profile.interests?.map((interest) => interestLabels[interest]).join(", "),
      wide: true,
    },
    { label: "Bio", value: profile.bio, wide: true },
  ];
  const pending = review.status === "pending";
  const ownProfile = profile.profileId === user.id;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1.5">
          <Link
            className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-primary hover:underline"
            href="/staff/profile-reviews"
            prefetch={false}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to profile reviews
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[1.75rem]/tight font-semibold tracking-tight sm:text-[2rem]">
              {profile.name || "Profile review"}
            </h1>
            <Badge variant={decisionVariants[review.status]}>{decisionLabels[review.status]}</Badge>
          </div>
          <p className="font-mono text-xs text-muted-foreground wrap-anywhere">
            Profile ID: {profile.profileId}
          </p>
        </div>
      </div>

      <div
        className={
          pending
            ? "grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start"
            : "grid max-w-3xl gap-6"
        }
      >
        <div className="grid min-w-0 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Member details</CardTitle>
              <CardDescription>Submitted profile information and preferences.</CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-4 sm:grid-cols-2">
                {details
                  .filter(({ value }) => value)
                  .map(({ label, value, wide }) => (
                    <div key={label} className={wide ? "min-w-0 sm:col-span-2" : "min-w-0"}>
                      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
                      <dd className="mt-1 text-sm whitespace-pre-wrap wrap-anywhere">{value}</dd>
                    </div>
                  ))}
              </dl>
            </CardContent>
          </Card>

          {pending && (
            <Card>
              <CardHeader>
                <CardTitle id="review-images">Submitted images</CardTitle>
                <CardDescription>
                  Compare the profile picture and gallery photos against the private selfie.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ReviewMediaGrid
                  reviewId={reviewId}
                  initialMedia={{
                    profilePicture: profile.profilePicture,
                    media: profile.media,
                    verificationSelfie: profile.verificationSelfie,
                  }}
                />
              </CardContent>
            </Card>
          )}
        </div>

        {pending && (
          <div className="lg:sticky lg:top-20">
            {ownProfile ? (
              <Card>
                <CardHeader>
                  <CardTitle>Review decision</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">
                    Another reviewer must decide on your profile.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <ReviewDecisionForm reviewId={reviewId} onReload={reload} />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
