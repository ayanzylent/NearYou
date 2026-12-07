"use client";

import { type AccountStatus, accountConstants, staffConstants } from "@nearyou/constants";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { SessionErrorState, SessionLoadingState } from "@/components/auth/session-guard-state";
import { Button } from "@/components/ui/button";
import { MemberModeration, type ModeratedUser } from "./member-moderation";
import { useStaffQuery } from "./use-staff-query";

function buildPageHref(params: { q?: string; status?: AccountStatus; cursor?: string }) {
  const sp = new URLSearchParams();
  if (params.q) sp.set("q", params.q);
  if (params.status) sp.set("status", params.status);
  if (params.cursor) sp.set("cursor", params.cursor);
  const query = sp.toString();
  return query ? `/staff/users?${query}` : "/staff/users";
}

export function MemberModerationView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawCursor = searchParams.get("cursor");
  const rawStatus = searchParams.get("status");
  const rawQ = (searchParams.get("q") ?? "").trim();

  const invalidCursor = rawCursor !== null && !/^[a-f0-9]{24}$/.test(rawCursor);
  const status =
    rawStatus !== null
      ? accountConstants.accountStates.find((entry) => entry === rawStatus)
      : undefined;
  const invalidStatus = rawStatus !== null && !status;
  const invalidParams = invalidCursor || invalidStatus;

  useEffect(() => {
    if (invalidParams) router.replace("/staff/users");
  }, [invalidParams, router]);

  const cursor = !invalidCursor && rawCursor ? rawCursor : undefined;
  const q = rawQ.slice(0, staffConstants.maxUserSearchLength);

  const apiParams = new URLSearchParams();
  if (q) apiParams.set("q", q);
  if (status) apiParams.set("status", status);
  if (cursor) apiParams.set("cursor", cursor);
  const query = apiParams.toString() ? `?${apiParams}` : "";

  const { data, loading, error, reload } = useStaffQuery<{
    items: ModeratedUser[];
    nextCursor?: string;
  }>(invalidParams ? null : `admin/users${query}`, (problem) => {
    if (problem.code === "INVALID_CURSOR") {
      router.replace("/staff/users");
      return true;
    }
    return false;
  });

  if (invalidParams || (loading && !data)) return <SessionLoadingState />;
  if (error) {
    return <SessionErrorState message="Couldn’t load member accounts." onRetry={reload} />;
  }

  const items = data?.items ?? [];
  const nextCursor = data?.nextCursor;

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-[1.75rem]/tight font-semibold tracking-tight sm:text-[2rem]">
          Member moderation
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Inspect member account states and apply suspension, ban, or restore actions.
        </p>
      </div>

      <MemberModeration
        key={`${q}|${status ?? ""}|${cursor ?? "first"}`}
        users={items}
        initialQuery={q}
        activeStatus={status}
        onRefresh={reload}
      />

      {(cursor || nextCursor) && (
        <nav aria-label="Member moderation pages" className="flex flex-wrap gap-3">
          {cursor && (
            <Button asChild variant="outline">
              <Link href={buildPageHref({ q: q || undefined, status })} prefetch={false}>
                First page
              </Link>
            </Button>
          )}
          {nextCursor && (
            <Button asChild variant="outline">
              <Link
                href={buildPageHref({ q: q || undefined, status, cursor: nextCursor })}
                prefetch={false}
              >
                Next page
              </Link>
            </Button>
          )}
        </nav>
      )}
    </div>
  );
}
