import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { type StaffAccount, StaffManagement } from "@/components/staff/staff-management";
import { Button } from "@/components/ui/button";
import { getPageApi, requireAdminPage } from "@/lib/auth-server";
import { ApiError } from "@/lib/member-api";

export const metadata: Metadata = { title: "Manage staff" };

export default async function StaffTeamPage({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string | string[] }>;
}) {
  const { user } = await requireAdminPage();
  const { cursor } = await searchParams;
  if (cursor !== undefined && (typeof cursor !== "string" || !/^[a-f0-9]{24}$/.test(cursor))) {
    redirect("/staff/team");
  }

  const query = cursor ? `?${new URLSearchParams({ cursor })}` : "";
  const { items, nextCursor } = await getPageApi<{ items: StaffAccount[]; nextCursor?: string }>(
    `admin/staff${query}`,
  ).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 403) redirect("/");
    throw error;
  });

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
      <StaffManagement key={cursor ?? "first"} accounts={items} adminId={user.id} />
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
