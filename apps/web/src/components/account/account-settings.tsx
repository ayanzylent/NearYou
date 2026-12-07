"use client";

import { ChevronLeft, Mail, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { authProviderInfo } from "@/components/auth/provider-icons";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { Button } from "@/components/ui/button";
import { useAccount } from "./account-provider";
import { DeleteAccountDialog } from "./delete-account-dialog";

export function AccountSettings() {
  const { snapshot } = useAccount();

  return (
    <section
      aria-labelledby="account-settings-title"
      className="min-h-0 overflow-y-auto p-5 sm:p-6 lg:p-8"
    >
      <div className="mx-auto flex w-full max-w-[448px] flex-col gap-6 pb-8 min-[1024px]:max-w-[520px]">
        <header className="flex flex-col items-start gap-2">
          <Button asChild variant="ghost" className="-ml-3 min-h-11">
            <Link href="/account">
              <ChevronLeft aria-hidden="true" />
              Back to profile
            </Link>
          </Button>
          <div>
            <h1
              id="account-settings-title"
              className="text-[2rem]/tight font-semibold tracking-tight"
            >
              Account settings
              <span className="text-primary" aria-hidden="true">
                .
              </span>
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Manage how you sign in, your active session, and account deletion.
            </p>
          </div>
        </header>

        <section
          aria-labelledby="sign-in-methods-heading"
          className="grid gap-3 border-t border-border pt-6"
        >
          <div>
            <h2 id="sign-in-methods-heading" className="text-base font-semibold">
              Sign-in methods
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Connected ways to access your account.
            </p>
          </div>
          {snapshot.authProviders.length > 0 ? (
            <ul className="divide-y divide-border">
              {snapshot.authProviders.map((providerId) => {
                const { label, icon } = authProviderInfo(providerId);
                return (
                  <li
                    key={providerId}
                    className="flex items-center gap-3 py-3 first:pt-1 last:pb-0"
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-muted/60">
                      {icon}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{label}</p>
                      {snapshot.email && (
                        <p className="truncate text-xs text-muted-foreground">{snapshot.email}</p>
                      )}
                    </div>
                    <span className="shrink-0 text-xs font-medium text-muted-foreground">
                      Connected
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            snapshot.email && (
              <div className="flex items-center gap-3 pt-1">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-muted/60">
                  <Mail className="size-5 text-muted-foreground" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">Account email</p>
                  <p className="truncate text-xs text-muted-foreground">{snapshot.email}</p>
                </div>
              </div>
            )
          )}
        </section>

        <section
          aria-labelledby="session-heading"
          className="flex flex-col gap-4 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="min-w-0">
            <h2 id="session-heading" className="text-base font-semibold">
              Session
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Sign out on this browser. You can sign back in anytime.
            </p>
          </div>
          <SignOutButton
            variant="outline"
            size="lg"
            wrapperClassName="w-full shrink-0 sm:w-auto sm:items-end"
            className="min-h-11 w-full sm:w-auto"
          />
        </section>

        <section
          aria-labelledby="danger-zone-heading"
          className="grid gap-4 rounded-2xl border border-destructive/30 bg-destructive/5 p-5"
        >
          <div className="grid gap-1.5">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-destructive uppercase">
              <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />
              Danger zone
            </p>
            <h2 id="danger-zone-heading" className="text-base font-semibold">
              Delete account
            </h2>
            <p className="text-sm text-muted-foreground">
              Once deleted, your profile, photos, and verification records are permanently removed,
              active conversations are closed, and pending chat requests are cancelled. This cannot
              be undone.
            </p>
          </div>
          <div>
            <DeleteAccountDialog />
          </div>
        </section>
      </div>
    </section>
  );
}
