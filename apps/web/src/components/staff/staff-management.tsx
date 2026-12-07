"use client";

import { type AccountStatus, type StaffRole, staffConstants } from "@nearyou/constants";
import { UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useState, useTransition } from "react";
import {
  accountStatusBadgeVariant,
  accountStatusLabels,
  initialsFor,
} from "@/components/staff/staff-display";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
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
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, jsonMutation, memberApi } from "@/lib/member-api";

export type StaffAccount = {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
  status: AccountStatus;
};

const actionErrors: Record<string, string> = {
  STAFF_ACCOUNT_NOT_FOUND: "That account could not be found.",
  STAFF_ACCOUNT_INACTIVE: "Only active accounts can be given staff access.",
  STAFF_EMAIL_UNVERIFIED: "This account needs a verified Google email before it can be added.",
  STAFF_ROLE_ALREADY_ASSIGNED: "This account already has staff access.",
  STAFF_ADMIN_PROTECTED: "This account has administrator access. Manage it outside this panel.",
};

function actionError(problem: unknown, fallback: string) {
  if (!(problem instanceof ApiError)) return fallback;
  if (problem.status === 401 || problem.status === 403) {
    return "Sign in with an active administrator account to manage staff.";
  }
  return actionErrors[problem.code] ?? fallback;
}

function RemoveStaffAccess({
  account,
  disabled,
  onRemoved,
}: {
  account: StaffAccount;
  disabled: boolean;
  onRemoved: (name: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState("");
  const name = account.name || account.email || account.id;
  const identity = account.name && account.email ? `${account.name} (${account.email})` : name;

  async function remove() {
    if (removing) return;
    setRemoving(true);
    setError("");
    try {
      await memberApi(`admin/staff/${encodeURIComponent(account.id)}`, { method: "DELETE" });
      setOpen(false);
      onRemoved(name);
    } catch (problem) {
      setError(actionError(problem, "Couldn’t remove staff access. Try again."));
    } finally {
      setRemoving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (removing) return;
        setError("");
        setOpen(nextOpen);
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          aria-label={`Remove staff access for ${identity}`}
        >
          Remove access
        </Button>
      </DialogTrigger>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Remove staff access?</DialogTitle>
          <DialogDescription className="wrap-anywhere">
            {identity} will return to the member role and lose access to staff tools.
          </DialogDescription>
        </DialogHeader>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" disabled={removing}>
              Cancel
            </Button>
          </DialogClose>
          <Button type="button" variant="destructive" disabled={removing} onClick={remove}>
            {removing ? "Removing…" : "Remove staff access"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function StaffManagement({
  accounts,
  adminId,
  onRefresh,
}: {
  accounts: StaffAccount[];
  adminId: string;
  onRefresh?: () => void;
}) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [email, setEmail] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function refreshDirectory(message: string) {
    setNotice(message);
    if (onRefresh) onRefresh();
    else startRefresh(() => router.refresh());
  }

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (adding || refreshing) return;
    setAdding(true);
    setError("");
    setNotice("");
    try {
      const account = await memberApi<StaffAccount>(
        "admin/staff",
        jsonMutation("POST", { email: email.trim() }),
      );
      setEmail("");
      refreshDirectory(`Staff access granted to ${account.email}.`);
    } catch (problem) {
      if (problem instanceof ApiError && problem.code === "STAFF_ACCOUNT_NOT_FOUND") {
        setError("Account not found. Ask them to sign in with Google first.");
      } else if (problem instanceof ApiError && problem.code === "INVALID_REQUEST") {
        setError("Enter a valid email address.");
      } else {
        setError(actionError(problem, "Couldn’t add staff access. Try again."));
      }
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle id="add-staff">Add staff</CardTitle>
          <CardDescription>
            Use an existing member’s Google sign-in email. Their account will switch to staff tools
            for reviewing profiles and chat reports.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="grid gap-2" onSubmit={add}>
            <Label htmlFor="staff-email">Google sign-in email</Label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id="staff-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="off"
                maxLength={staffConstants.maxEmailLength}
                placeholder="teammate@example.com"
                required
                disabled={adding}
                aria-describedby={error ? "add-staff-error" : undefined}
              />
              <Button type="submit" disabled={adding || refreshing}>
                <UserPlus aria-hidden="true" />
                {adding ? "Adding…" : "Add staff"}
              </Button>
            </div>
            {error && (
              <p id="add-staff-error" role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </form>
        </CardContent>
      </Card>

      <section aria-labelledby="staff-directory" className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="staff-directory" className="text-lg font-semibold">
            Staff directory
          </h2>
          <div role="status" className={notice ? "text-sm text-muted-foreground" : "sr-only"}>
            {notice}
          </div>
        </div>
        {accounts.length ? (
          <Card className="gap-0 py-0">
            <ul className="divide-y">
              {accounts.map((account) => {
                const displayName = account.name || account.email || account.id;
                return (
                  <li
                    key={account.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar size="default">
                        <AvatarFallback className="bg-secondary text-xs font-semibold text-secondary-foreground">
                          {initialsFor(account.name, account.email || account.id)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 wrap-anywhere">
                        <p className="text-sm font-medium">
                          {displayName}
                          {account.id === adminId && (
                            <span className="text-muted-foreground"> (you)</span>
                          )}
                        </p>
                        {account.name && account.email && (
                          <p className="mt-0.5 text-xs text-muted-foreground">{account.email}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={account.role === "admin" ? "secondary" : "outline"}>
                        {account.role === "admin" ? "Admin" : "Staff"}
                      </Badge>
                      <Badge variant={accountStatusBadgeVariant(account.status)}>
                        {accountStatusLabels[account.status]}
                      </Badge>
                      {account.role === "staff" && (
                        <RemoveStaffAccess
                          account={account}
                          disabled={adding || refreshing}
                          onRemoved={(name) =>
                            refreshDirectory(`Staff access removed for ${name}.`)
                          }
                        />
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        ) : (
          <Card>
            <CardContent className="py-8 text-sm text-muted-foreground">
              No staff accounts on this page.
            </CardContent>
          </Card>
        )}
      </section>
    </div>
  );
}
