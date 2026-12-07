"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { useMemberSession } from "@/components/chat/member-session";
import {
  type OnboardingDraft,
  type StepErrors,
  useOnboardingDraft,
  validateDetailsFields,
  validatePreferenceFields,
} from "@/components/onboarding/onboarding-draft";
import {
  AboutFields,
  DetailsFields,
  PreferenceFields,
} from "@/components/onboarding/onboarding-fields";
import { Separator } from "@/components/ui/separator";
import { authClient } from "@/lib/auth-client";
import { type AccountSnapshot, saveAccountDetails } from "./account-api";
import { describeAccountProblem, EditSaveBar, type SaveProblem } from "./account-edit-shared";
import { useAccount } from "./account-provider";

function sameValues(a: readonly string[], b: readonly string[]) {
  if (a.length !== b.length) return false;
  const set = new Set(b);
  return a.every((item) => set.has(item));
}

export function hasDetailsChanges(draft: OnboardingDraft, saved: AccountSnapshot["details"]) {
  return (
    draft.name !== saved.name ||
    draft.dateOfBirth !== saved.dateOfBirth ||
    draft.gender !== saved.gender ||
    !sameValues(draft.preferences.genders, saved.preferences.genders) ||
    draft.preferences.ageRange.min !== saved.preferences.ageRange.min ||
    draft.preferences.ageRange.max !== saved.preferences.ageRange.max ||
    draft.relationshipIntention !== (saved.relationshipIntention ?? "") ||
    draft.bio !== (saved.bio ?? "") ||
    !sameValues(draft.interests, saved.interests)
  );
}

export function AccountDetailsForm({
  onSavingChange,
}: {
  onSavingChange: (saving: boolean) => void;
}) {
  const { snapshot, setSnapshot, reload } = useAccount();
  const { draft, update } = useOnboardingDraft();
  const { refresh: refreshMemberSession } = useMemberSession();
  const { refetch: refetchSession } = authClient.useSession();
  const savedRef = useRef(snapshot);
  savedRef.current = snapshot;
  const busy = useRef(false);

  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<SaveProblem>();
  const [notice, setNotice] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    onSavingChange(saving);
  }, [saving, onSavingChange]);

  const errors: StepErrors = attempted
    ? { ...validateDetailsFields(draft), ...validatePreferenceFields(draft) }
    : {};
  const dirty = hasDetailsChanges(draft, snapshot.details);
  const reloadRequired = Boolean(problem?.reload);

  async function saveDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || reloadRequired) return;

    const currentErrors = { ...validateDetailsFields(draft), ...validatePreferenceFields(draft) };
    if (Object.keys(currentErrors).length > 0) {
      setAttempted(true);
      setNotice("");
      requestAnimationFrame(() =>
        formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      );
      return;
    }
    if (!draft.gender) return;

    busy.current = true;
    setSaving(true);
    setProblem(undefined);
    setNotice("");
    try {
      const trimmedBio = draft.bio.trim();
      const next = await saveAccountDetails(savedRef.current.revision, {
        name: draft.name.trim(),
        dateOfBirth: draft.dateOfBirth,
        gender: draft.gender,
        preferences: draft.preferences,
        relationshipIntention: draft.relationshipIntention || null,
        bio: trimmedBio || null,
        interests: draft.interests,
      });
      savedRef.current = next;
      setSnapshot(next);
      update({
        name: next.details.name,
        dateOfBirth: next.details.dateOfBirth,
        gender: next.details.gender,
        preferences: next.details.preferences,
        relationshipIntention: next.details.relationshipIntention ?? "",
        bio: next.details.bio ?? "",
        interests: next.details.interests,
      });
      setAttempted(false);
      setNotice("Profile details saved.");
      refreshMemberSession();
      void refetchSession().catch(() => undefined);
    } catch (error) {
      setProblem(describeAccountProblem(error));
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => void saveDetails(event)}
      className="@container flex flex-col gap-6"
    >
      <div inert={saving || reloadRequired} aria-busy={saving} className="flex flex-col gap-6">
        <section aria-labelledby="edit-basics-heading" className="grid gap-4">
          <h2
            id="edit-basics-heading"
            className="text-xs font-semibold tracking-wide text-muted-foreground uppercase"
          >
            Basics
          </h2>
          <DetailsFields errors={errors} />
        </section>

        <Separator />

        <section aria-labelledby="edit-preferences-heading" className="grid gap-4">
          <h2
            id="edit-preferences-heading"
            className="text-xs font-semibold tracking-wide text-muted-foreground uppercase"
          >
            Dating preferences
          </h2>
          <PreferenceFields errors={errors} includeAbout={false} />
        </section>

        <Separator />

        <section aria-labelledby="edit-about-heading" className="grid gap-4">
          <h2
            id="edit-about-heading"
            className="text-xs font-semibold tracking-wide text-muted-foreground uppercase"
          >
            About you
          </h2>
          <div className="flex flex-col gap-6">
            <AboutFields errors={errors} />
          </div>
        </section>
      </div>

      <EditSaveBar
        submitLabel="Save details"
        savingLabel="Saving…"
        saving={saving}
        disabled={saving || reloadRequired || !dirty}
        problem={problem}
        statusMessage={!problem ? notice : undefined}
        onReload={reload}
      />
    </form>
  );
}
