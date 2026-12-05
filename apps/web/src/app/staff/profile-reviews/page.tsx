import { displayTimeZone } from "@dating/constants";
import { ChevronRight, UserCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { initialsFor } from "@/components/staff/staff-display";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getPageApi, requireStaffPage } from "@/lib/auth-server";
import { ApiError } from "@/lib/member-api";

export const metadata: Metadata = { title: "Profile reviews" };

type ReviewQueue = {
  items: {
    review: { id: string; submittedAt: string };
    profileId: string;
    name?: string;
    profilePicture?: { id: string; url: string; expiresAt: string };
  }[];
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
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[1.75rem]/tight font-semibold tracking-tight sm:text-[2rem]">
            Profile reviews
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Verify submitted member details, gallery photos, and verification selfies.
          </p>
        </div>
        {items.length > 0 && (
          <Badge variant="secondary" className="tabular-nums">
            {items.length} on page
          </Badge>
        )}
      </div>

      {!items.length ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
            <div className="grid size-10 place-items-center rounded-full bg-muted text-muted-foreground">
              <UserCheck className="size-5" aria-hidden="true" />
            </div>
            <p className="font-medium">No pending profile reviews</p>
            <p className="text-sm text-muted-foreground">
              New member verification submissions will appear here automatically.
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card className="gap-0 py-0">
          <ul className="divide-y">
            {items.map(({ review, profileId, name, profilePicture }) => {
              const displayName = name || `Profile ${profileId}`;
              return (
                <li key={review.id}>
                  <Link
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:px-5"
                    href={`/staff/profile-reviews/${review.id}`}
                    prefetch={false}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar size="lg">
                        {profilePicture?.url && (
                          <AvatarImage
                            src={profilePicture.url}
                            alt={displayName}
                            referrerPolicy="no-referrer"
                          />
                        )}
                        <AvatarFallback className="bg-primary/12 text-xs font-semibold text-primary">
                          {initialsFor(name, profileId)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate font-medium">{displayName}</span>
                          <Badge variant="secondary">Pending</Badge>
                        </div>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                          <time dateTime={review.submittedAt} className="tabular-nums">
                            Submitted {submissionDate.format(new Date(review.submittedAt))}
                          </time>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono wrap-anywhere">{profileId}</span>
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground">
                      Review
                      <ChevronRight className="size-4" aria-hidden="true" />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {(cursor || nextCursor) && (
        <nav aria-label="Review queue pages" className="flex flex-wrap gap-3">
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
    </div>
  );
}
