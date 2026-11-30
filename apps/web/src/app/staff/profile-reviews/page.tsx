import { displayTimeZone } from "@dating/constants";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { getPageApi, requireStaffPage } from "@/lib/auth-server";
import { ApiError } from "@/lib/member-api";

export const metadata: Metadata = { title: "Profile reviews" };

type ReviewQueue = {
  items: { review: { id: string; submittedAt: string }; profileId: string }[];
  nextCursor?: string;
};

const submissionDate = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: displayTimeZone,
});

export default async function ProfileReviewsPage({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string | string[] }>;
}) {
  await requireStaffPage();
  const { cursor } = await searchParams;
  if (cursor !== undefined && (typeof cursor !== "string" || !/^[a-f0-9]{24}$/.test(cursor))) {
    redirect("/staff/profile-reviews");
  }
  const query = cursor ? `?${new URLSearchParams({ cursor })}` : "";
  const { items, nextCursor } = await getPageApi<ReviewQueue>(`admin/reviews${query}`).catch(
    (error: unknown) => {
      if (error instanceof ApiError && error.status === 403) redirect("/");
      if (error instanceof ApiError && error.code === "INVALID_CURSOR") {
        redirect("/staff/profile-reviews");
      }
      throw error;
    },
  );

  return (
    <main>
      <h1 className="mb-6 text-[2rem]/tight font-semibold tracking-tight">Profile reviews</h1>
      {!items.length && <p className="text-muted-foreground">No pending profile reviews.</p>}
      <ul className="grid gap-3">
        {items.map(({ review, profileId }) => (
          <li key={review.id} className="rounded-2xl border p-4">
            <Link
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-sm font-medium hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              href={`/staff/profile-reviews/${review.id}`}
              prefetch={false}
            >
              <span className="wrap-anywhere">Profile {profileId}</span>
              <time dateTime={review.submittedAt} className="text-sm text-muted-foreground">
                {submissionDate.format(new Date(review.submittedAt))}
              </time>
            </Link>
          </li>
        ))}
      </ul>
      {(cursor || nextCursor) && (
        <nav aria-label="Review queue pages" className="mt-5 flex flex-wrap gap-3">
          {cursor && (
            <Button asChild variant="outline">
              <Link href="/staff/profile-reviews" prefetch={false}>
                First page
              </Link>
            </Button>
          )}
          {nextCursor && (
            <Button asChild variant="outline">
              <Link href={`/staff/profile-reviews?cursor=${nextCursor}`} prefetch={false}>
                Next page
              </Link>
            </Button>
          )}
        </nav>
      )}
    </main>
  );
}
