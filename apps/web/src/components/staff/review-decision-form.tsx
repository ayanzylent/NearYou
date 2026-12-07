"use client";

import { profileReviewConstants, type ReviewDecisionStatus } from "@nearyou/constants";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, jsonMutation, memberApi } from "@/lib/member-api";

export function ReviewDecisionForm({
  reviewId,
  onReload,
}: {
  reviewId: string;
  onReload?: () => void;
}) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState("");

  async function decide(status: ReviewDecisionStatus) {
    if (busy || stale) return;
    const feedback = reason.trim();
    if (status === "changes_requested" && !feedback) {
      setError("Enter a reason for the requested changes.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await memberApi(
        `admin/reviews/${reviewId}/decision`,
        jsonMutation("POST", {
          status,
          ...(status === "changes_requested" && { reason: feedback }),
        }),
      );
      window.location.replace("/staff/profile-reviews");
    } catch (problem) {
      if (problem instanceof ApiError && [401, 403].includes(problem.status)) {
        window.location.assign("/");
        return;
      }
      if (problem instanceof ApiError && [404, 409].includes(problem.status)) {
        setStale(true);
        setError("This submission is no longer pending.");
      } else {
        setError("Couldn’t save the decision. Please try again.");
      }
      setBusy(false);
    }
  }

  function requestChanges(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void decide("changes_requested");
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Review decision</CardTitle>
        <CardDescription>Approve the profile or explain what needs to be updated.</CardDescription>
      </CardHeader>
      <CardContent>
        <form className="grid gap-4" onSubmit={requestChanges}>
          <div className="grid gap-2">
            <Label htmlFor="review-reason">Reason for requested changes</Label>
            <Textarea
              id="review-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={profileReviewConstants.maxReasonLength}
              placeholder="Required only when requesting changes…"
              rows={4}
              disabled={busy || stale}
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="grid gap-2">
            <Button type="button" disabled={busy || stale} onClick={() => void decide("approved")}>
              Approve profile
            </Button>
            <Button type="submit" variant="outline" disabled={busy || stale}>
              Request changes
            </Button>
            {stale && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => (onReload ? onReload() : router.refresh())}
              >
                Reload review
              </Button>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
