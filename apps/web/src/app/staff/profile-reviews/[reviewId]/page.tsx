import type { Gender, Intention, Interest, ReviewStatus } from "@dating/constants";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  genderLabels,
  intentionLabels,
  interestLabels,
} from "@/components/onboarding/onboarding-config";
import { ReviewDecisionForm } from "@/components/staff/review-decision-form";
import { getPageApi, requireStaffPage } from "@/lib/auth-server";
import { ApiError } from "@/lib/member-api";

export const metadata: Metadata = { title: "Profile review" };

const decisionLabels = {
  pending: "Pending",
  approved: "Approved",
  changes_requested: "Changes requested",
} as const satisfies Record<ReviewStatus, string>;

type ReviewDetails = {
  review: { status: ReviewStatus; reason?: string };
  profileId: string;
  name?: string;
  gender?: Gender;
  preferences?: { genders: Gender[]; ageRange: { min: number; max: number } };
  bio?: string;
  interests?: Interest[];
  relationshipIntention?: Intention;
  profilePicture?: string;
  media: string[];
  verificationSelfieId?: string;
};

export default async function ProfileReviewPage({
  params,
}: {
  params: Promise<{ reviewId: string }>;
}) {
  const session = await requireStaffPage();
  const { reviewId } = await params;
  if (!/^[a-f0-9]{24}$/.test(reviewId)) notFound();

  const profile = await getPageApi<ReviewDetails>(`admin/reviews/${reviewId}`).catch(
    (error: unknown) => {
      if (error instanceof ApiError && error.status === 404) notFound();
      if (error instanceof ApiError && error.status === 403) redirect("/");
      throw error;
    },
  );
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
    },
    { label: "Bio", value: profile.bio },
  ];
  const images = [
    { id: profile.profilePicture, label: "Profile picture" },
    ...profile.media.map((id, index) => ({ id, label: `Gallery photo ${index + 1}` })),
    { id: profile.verificationSelfieId, label: "Private verification selfie" },
  ];
  const pending = review.status === "pending";
  const ownProfile = profile.profileId === session.user.id;

  return (
    <main className="grid gap-6">
      <div className="grid gap-2">
        <Link
          className="w-fit text-sm text-primary hover:underline"
          href="/staff/profile-reviews"
          prefetch={false}
        >
          Back to profile reviews
        </Link>
        <h1 className="text-[2rem]/tight font-semibold tracking-tight">Profile review</h1>
      </div>
      <dl className="grid gap-4 rounded-2xl border p-4 sm:grid-cols-2 sm:p-5">
        {details
          .filter(({ value }) => value)
          .map(({ label, value }) => (
            <div key={label} className="min-w-0">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="whitespace-pre-wrap wrap-anywhere">{value}</dd>
            </div>
          ))}
      </dl>
      {pending && (
        <>
          <section aria-labelledby="review-images" className="grid gap-3">
            <h2 id="review-images" className="font-semibold">
              Submitted images
            </h2>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              {images.map(
                ({ id, label }) =>
                  id && (
                    <figure key={id} className="grid gap-2">
                      <div className="relative aspect-square overflow-hidden rounded-2xl bg-muted">
                        <Image
                          src={`/api/v1/admin/reviews/${reviewId}/media/${id}`}
                          alt={label}
                          fill
                          unoptimized
                          className="object-contain"
                        />
                      </div>
                      <figcaption className="text-sm text-muted-foreground">{label}</figcaption>
                    </figure>
                  ),
              )}
            </div>
          </section>
          {ownProfile ? (
            <p className="text-sm text-muted-foreground">
              Another reviewer must decide on your profile.
            </p>
          ) : (
            <ReviewDecisionForm reviewId={reviewId} />
          )}
        </>
      )}
    </main>
  );
}
