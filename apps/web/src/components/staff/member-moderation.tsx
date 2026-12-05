"use client";

import { type AccountStatus, accountConstants, staffConstants } from "@dating/constants";
import { Search, ShieldAlert, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useState, useTransition } from "react";
import {
  accountStatusBadgeVariant,
  accountStatusLabels,
  initialsFor,
} from "@/components/staff/staff-display";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ApiError, jsonMutation, memberApi } from "@/lib/member-api";

export type ModeratedUser = {
  id: string;
  name: string;
  email: string;
  status: AccountStatus;
  updatedAt?: string;
  photoUrl?: string;
  photoExpiresAt?: string;
};

type ModerationAction = (typeof accountConstants.staffStates)[number] | "restore";

const actionMeta: Record<
  ModerationAction,
  {
    label: string;
    variant: "outline" | "secondary" | "destructive";
    title: string;
    description: string;
  }
> = {
  restore: {
    label: "Restore",
    variant: "outline",
    title: "Restore member access?",
    description: "This returns the member to their active or profile-review status.",
  },
  under_review: {
    label: "Under review",
    variant: "secondary",
    title: "Place account under review?",
    description: "The member will lose access to member features until an admin restores them.",
  },
  suspended: {
    label: "Suspend",
    variant: "outline",
    title: "Suspend member account?",
    description: "Suspending restricts sign-in and member features immediately.",
  },
  banned: {
    label: "Ban",
    variant: "destructive",
    title: "Ban member account?",
    description: "Banning permanently blocks this member from using Dating.",
  },
};

const statusFilterOrder: readonly AccountStatus[] = [
  "approved",
  "under_review",
  "suspended",
  "banned",
  "pending",
  "changes_requested",
  "active",
  "paused",
  "deactivated",
];

function usersHref(params: { q?: string; status?: AccountStatus }) {
  const sp = new URLSearchParams();
  if (params.q) sp.set("q", params.q);
  if (params.status) sp.set("status", params.status);
  const query = sp.toString();
  return query ? `/staff/users?${query}` : "/staff/users";
}

function moderationError(problem: unknown, fallback: string) {
  if (!(problem instanceof ApiError)) return fallback;
  if (problem.status === 401 || problem.status === 403) {
    if (problem.code === "STAFF_TARGET_FORBIDDEN") {
      return "Staff and administrator accounts cannot be moderated here.";
    }
    if (problem.code === "SELF_RESTRICTION_FORBIDDEN") {
      return "You cannot change your own account status.";
    }
    return "Sign in with an active administrator account to moderate members.";
  }
  if (problem.code === "USER_NOT_FOUND") {
    return "That member account could not be found.";
  }
  return fallback;
}

export function MemberModeration({
  users,
  initialQuery,
  activeStatus,
}: {
  users: ModeratedUser[];
  initialQuery: string;
  activeStatus?: AccountStatus;
}) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [query, setQuery] = useState(initialQuery);
  const [pendingAction, setPendingAction] = useState<{
    user: ModeratedUser;
    action: ModerationAction;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    setError("");
    router.push(usersHref({ q: query.trim() || undefined, status: activeStatus }));
  }

  function applyStatusFilter(status?: AccountStatus) {
    setNotice("");
    setError("");
    router.push(usersHref({ q: query.trim() || undefined, status }));
  }

  function clearFilters() {
    setQuery("");
    setNotice("");
    setError("");
    router.push("/staff/users");
  }

  async function confirmModeration() {
    if (!pendingAction || submitting) return;
    setSubmitting(true);
    setError("");
    setNotice("");
    const { user, action } = pendingAction;
    try {
      const updated = await memberApi<{ id: string; status: AccountStatus }>(
        `admin/users/${encodeURIComponent(user.id)}/status`,
        jsonMutation("PATCH", { status: action }),
      );
      setPendingAction(null);
      const displayName = user.name || user.email || user.id;
      setNotice(`${displayName} status updated to ${accountStatusLabels[updated.status]}.`);
      startRefresh(() => router.refresh());
    } catch (problem) {
      setError(moderationError(problem, "Couldn’t update member status. Try again."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Find members</CardTitle>
          <CardDescription>
            Search by name, Google email, or 24-character user ID, or filter by account status.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <form className="flex flex-col gap-2 sm:flex-row" onSubmit={submitSearch}>
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                aria-label="Search members"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                maxLength={staffConstants.maxUserSearchLength}
                placeholder="Name, email, or user ID…"
                className="pl-9"
              />
            </div>
            <div className="flex gap-2">
              <Button type="submit" disabled={refreshing}>
                Search
              </Button>
              {(initialQuery || activeStatus) && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={clearFilters}
                  disabled={refreshing}
                >
                  <X aria-hidden="true" />
                  Clear
                </Button>
              )}
            </div>
          </form>

          <fieldset className="flex flex-wrap gap-1.5">
            <legend className="sr-only">Filter by status</legend>
            <Button
              type="button"
              size="xs"
              variant={!activeStatus ? "default" : "outline"}
              aria-pressed={!activeStatus}
              onClick={() => applyStatusFilter(undefined)}
            >
              All
            </Button>
            {statusFilterOrder.map((status) => (
              <Button
                key={status}
                type="button"
                size="xs"
                variant={activeStatus === status ? "default" : "outline"}
                aria-pressed={activeStatus === status}
                onClick={() => applyStatusFilter(status)}
              >
                {accountStatusLabels[status]}
              </Button>
            ))}
          </fieldset>
        </CardContent>
      </Card>

      <div role="status" className={notice ? "text-sm text-muted-foreground" : "sr-only"}>
        {notice}
      </div>

      {!users.length ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
            <div className="grid size-10 place-items-center rounded-full bg-muted text-muted-foreground">
              <ShieldAlert className="size-5" aria-hidden="true" />
            </div>
            <p className="font-medium">No matching members</p>
            <p className="text-sm text-muted-foreground">
              Adjust your search query or status filter to view member accounts.
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card className="gap-0 py-0">
          <ul className="divide-y">
            {users.map((user) => {
              const isRestricted = accountConstants.staffStates.some(
                (state) => state === user.status,
              );
              const actions: ModerationAction[] = [
                ...(isRestricted ? (["restore"] as const) : []),
                ...accountConstants.staffStates.filter((state) => state !== user.status),
              ];
              const displayName = user.name || user.email || user.id;

              return (
                <li
                  key={user.id}
                  className="flex flex-col gap-3 px-4 py-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar size="lg">
                      {user.photoUrl && (
                        <AvatarImage
                          src={user.photoUrl}
                          alt={displayName}
                          referrerPolicy="no-referrer"
                        />
                      )}
                      <AvatarFallback className="bg-secondary text-xs font-semibold text-secondary-foreground">
                        {initialsFor(user.name, user.email || user.id)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate font-medium">{displayName}</p>
                        <Badge variant={accountStatusBadgeVariant(user.status)}>
                          {accountStatusLabels[user.status]}
                        </Badge>
                      </div>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                        {user.email && <span className="wrap-anywhere">{user.email}</span>}
                        {user.email && <span aria-hidden="true">·</span>}
                        <span className="font-mono wrap-anywhere">{user.id}</span>
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {actions.map((action) => {
                      const meta = actionMeta[action];
                      return (
                        <Button
                          key={action}
                          type="button"
                          size="sm"
                          variant={meta.variant}
                          disabled={refreshing}
                          onClick={() => {
                            setError("");
                            setPendingAction({ user, action });
                          }}
                        >
                          {meta.label}
                        </Button>
                      );
                    })}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <Dialog
        open={Boolean(pendingAction)}
        onOpenChange={(nextOpen) => {
          if (submitting) return;
          if (!nextOpen) {
            setError("");
            setPendingAction(null);
          }
        }}
      >
        <DialogContent showCloseButton={false}>
          {pendingAction && (
            <>
              <DialogHeader>
                <DialogTitle>{actionMeta[pendingAction.action].title}</DialogTitle>
                <DialogDescription className="wrap-anywhere">
                  {pendingAction.user.name || pendingAction.user.email || pendingAction.user.id}:{" "}
                  {actionMeta[pendingAction.action].description}
                </DialogDescription>
              </DialogHeader>
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              <DialogFooter>
                <DialogClose asChild>
                  <Button type="button" variant="outline" disabled={submitting}>
                    Cancel
                  </Button>
                </DialogClose>
                <Button
                  type="button"
                  variant={pendingAction.action === "banned" ? "destructive" : "default"}
                  disabled={submitting}
                  onClick={() => void confirmModeration()}
                >
                  {submitting ? "Updating…" : actionMeta[pendingAction.action].label}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
