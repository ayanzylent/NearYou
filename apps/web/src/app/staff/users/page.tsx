import { type AccountStatus, accountConstants, staffConstants } from "@dating/constants";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MemberModeration, type ModeratedUser } from "@/components/staff/member-moderation";
import { Button } from "@/components/ui/button";
import { getPageApi, requireAdminPage } from "@/lib/auth-server";
import { ApiError } from "@/lib/member-api";

export const metadata: Metadata = { title: "Member moderation" };

function buildPageHref(params: { q?: string; status?: AccountStatus; cursor?: string }) {
  const sp = new URLSearchParams();
  if (params.q) sp.set("q", params.q);
  if (params.status) sp.set("status", params.status);
  if (params.cursor) sp.set("cursor", params.cursor);
  const query = sp.toString();
  return query ? `/staff/users?${query}` : "/staff/users";
}

export default async function StaffUsersPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string | string[];
    status?: string | string[];
    cursor?: string | string[];
  }>;
}) {
  await requireAdminPage();
  const params = await searchParams;
  const cursor = typeof params.cursor === "string" ? params.cursor : undefined;
  if (cursor !== undefined && !/^[a-f0-9]{24}$/.test(cursor)) {
    redirect("/staff/users");
  }

  const rawStatus = typeof params.status === "string" ? params.status : undefined;
  const status = accountConstants.accountStates.find((entry) => entry === rawStatus);
  if (rawStatus !== undefined && !status) {
    redirect("/staff/users");
  }

  const rawQ = typeof params.q === "string" ? params.q.trim() : "";
  const q = rawQ.slice(0, staffConstants.maxUserSearchLength);

  const apiParams = new URLSearchParams();
  if (q) apiParams.set("q", q);
  if (status) apiParams.set("status", status);
  if (cursor) apiParams.set("cursor", cursor);
  const query = apiParams.toString() ? `?${apiParams}` : "";

  const { items, nextCursor } = await getPageApi<{ items: ModeratedUser[]; nextCursor?: string }>(
    `admin/users${query}`,
  ).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 403) redirect("/");
    if (error instanceof ApiError && error.code === "INVALID_CURSOR") {
      redirect("/staff/users");
    }
    throw error;
  });

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-[1.75rem]/tight font-semibold tracking-tight sm:text-[2rem]">
          Member moderation
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Inspect member account states and apply under-review, suspension, ban, or restore actions.
        </p>
      </div>

      <MemberModeration
        key={`${q}|${status ?? ""}|${cursor ?? "first"}`}
        users={items}
        initialQuery={q}
        activeStatus={status}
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
