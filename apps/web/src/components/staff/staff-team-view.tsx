"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { SessionErrorState, SessionLoadingState } from "@/components/auth/session-guard-state";
import { Button } from "@/components/ui/button";
import { useStaffSession } from "./staff-gate";
import { type StaffAccount, StaffManagement } from "./staff-management";
import { useStaffQuery } from "./use-staff-query";

export function StaffTeamView() {
  const user = useStaffSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawCursor = searchParams.get("cursor");
  const invalidCursor = rawCursor !== null && !/^[a-f0-9]{24}$/.test(rawCursor);
  const cursor = !invalidCursor && rawCursor ? rawCursor : undefined;

  useEffect(() => {
    if (invalidCursor) router.replace("/staff/team");
  }, [invalidCursor, router]);

  const query = cursor ? `?${new URLSearchParams({ cursor })}` : "";
  const { data, loading, error, reload } = useStaffQuery<{
    items: StaffAccount[];
    nextCursor?: string;
  }>(invalidCursor ? null : `admin/staff${query}`);

  if (invalidCursor || (loading && !data)) return <SessionLoadingState />;
  if (error) {
    return <SessionErrorState message="Couldn’t load the staff directory." onRetry={reload} />;
  }

  const items = data?.items ?? [];
  const nextCursor = data?.nextCursor;

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-[1.75rem]/tight font-semibold tracking-tight sm:text-[2rem]">
          Manage staff
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Grant or revoke moderation tool access for verified Google accounts.
        </p>
      </div>
      <StaffManagement
        key={cursor ?? "first"}
        accounts={items}
        adminId={user.id}
        onRefresh={reload}
      />
      {(cursor || nextCursor) && (
        <nav aria-label="Staff directory pages" className="flex flex-wrap gap-3">
          {cursor && (
            <Button asChild variant="outline">
              <Link href="/staff/team" prefetch={false}>
                First page
              </Link>
            </Button>
          )}
          {nextCursor && (
            <Button asChild variant="outline">
              <Link href={`/staff/team?cursor=${nextCursor}`} prefetch={false}>
                Next page
              </Link>
            </Button>
          )}
        </nav>
      )}
    </div>
  );
}
