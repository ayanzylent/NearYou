"use client";

import { ChevronLeft, Images, UserRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { draftFromSnapshot, useOnboardingDraft } from "@/components/onboarding/onboarding-draft";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AccountDetailsForm, hasDetailsChanges } from "./account-details-form";
import { AccountPhotosForm, hasPhotoChanges } from "./account-photos-form";
import { useAccount } from "./account-provider";

type EditSection = "details" | "photos";

export function AccountEditView() {
  const { snapshot } = useAccount();
  const { draft, update } = useOnboardingDraft();
  const savedRef = useRef(snapshot);
  savedRef.current = snapshot;

  const [section, setSection] = useState<EditSection>("details");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    update(draftFromSnapshot(savedRef.current));
  }, [update]);

  useEffect(() => {
    const syncFromHash = () => {
      setSection(window.location.hash === "#photos" ? "photos" : "details");
    };
    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, []);

  const detailsDirty = hasDetailsChanges(draft, snapshot.details);
  const photosDirty = hasPhotoChanges(draft, snapshot);
  const hasUnsaved = detailsDirty || photosDirty;
  const photoCount = (draft.profilePicture ? 1 : 0) + draft.media.length;

  function selectSection(next: string) {
    if (busy || (next !== "details" && next !== "photos")) return;
    setSection(next);
    window.history.replaceState(
      null,
      "",
      next === "photos" ? "/account/edit#photos" : "/account/edit",
    );
  }

  return (
    <section
      aria-labelledby="account-edit-title"
      className="min-h-0 overflow-y-auto px-5 pt-5 sm:px-6 sm:pt-6 lg:px-8 lg:pt-8"
    >
      <div className="mx-auto flex w-full max-w-[448px] flex-col gap-5 min-[1024px]:max-w-[520px]">
        <header className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            {busy ? (
              <Button type="button" variant="ghost" className="-ml-3 min-h-11" disabled>
                <ChevronLeft aria-hidden="true" />
                Back to profile
              </Button>
            ) : (
              <Button asChild variant="ghost" className="-ml-3 min-h-11">
                <Link href="/account">
                  <ChevronLeft aria-hidden="true" />
                  Back to profile
                </Link>
              </Button>
            )}
            {hasUnsaved && (
              <Badge variant="outline" className="text-muted-foreground">
                Unsaved changes
              </Badge>
            )}
          </div>
          <div>
            <h1 id="account-edit-title" className="text-[2rem]/tight font-semibold tracking-tight">
              Edit profile
              <span className="text-primary" aria-hidden="true">
                .
              </span>
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Changes update live in Discover and your active conversations.
            </p>
          </div>
        </header>

        <Tabs value={section} onValueChange={selectSection} className="gap-6">
          <TabsList aria-label="Edit profile sections">
            <TabsTrigger value="details" disabled={busy && section !== "details"}>
              <UserRound aria-hidden="true" />
              <span>Details</span>
              {detailsDirty && (
                <>
                  <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
                  <span className="sr-only">(unsaved)</span>
                </>
              )}
            </TabsTrigger>
            <TabsTrigger value="photos" disabled={busy && section !== "photos"}>
              <Images aria-hidden="true" />
              <span>Photos</span>
              <span className="rounded-full bg-foreground/8 px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                {photoCount}
              </span>
              {photosDirty && (
                <>
                  <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
                  <span className="sr-only">(unsaved)</span>
                </>
              )}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="details">
            <AccountDetailsForm onSavingChange={setBusy} />
          </TabsContent>
          <TabsContent value="photos">
            <AccountPhotosForm onSavingChange={setBusy} />
          </TabsContent>
        </Tabs>
      </div>
    </section>
  );
}
