"use client";

import { profileConstants } from "@dating/constants";
import { type ReactNode, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { BirthDatePicker } from "./birth-date-picker";
import {
  genderLabels,
  intentionLabels,
  type StepErrors,
  useOnboardingDraft,
} from "./onboarding-draft";

const { minAge, maxAge, maxBioLength } = profileConstants;

const interestLabels = Object.fromEntries(
  [
    "Music",
    "Movies",
    "Reading",
    "Cooking",
    "Travel",
    "Fitness",
    "Sports",
    "Outdoors",
    "Gaming",
    "Photography",
    "Art",
    "Dancing",
  ].map((interest) => [interest, interest]),
);

export function RequiredMark() {
  return (
    <>
      {" "}
      <span aria-hidden="true" className="text-destructive">
        *
      </span>
      <span className="sr-only"> (required)</span>
    </>
  );
}

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p className="m-0 text-sm leading-normal text-destructive" id={id} role="alert">
      {message}
    </p>
  );
}

function fieldAttributes(id: string, error?: string, hint?: string) {
  return {
    id,
    "aria-invalid": Boolean(error),
    "aria-describedby":
      [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined,
  };
}

function Field({
  id,
  label,
  error,
  hint,
  required = false,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Label htmlFor={id} className="leading-normal">
        {label}
        {required && <RequiredMark />}
      </Label>
      {children}
      {hint && (
        <p className="text-sm leading-normal text-muted-foreground" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}

function Choices<Value extends string>({
  name,
  legend,
  labels,
  selected,
  onSelect,
  onClear,
  multiple = false,
  error,
  pillOptions = false,
  required = true,
}: {
  name: string;
  legend: string;
  labels: Readonly<Record<Value, string>>;
  selected: readonly string[];
  onSelect: (value: Value) => void;
  onClear?: () => void;
  multiple?: boolean;
  error?: string;
  pillOptions?: boolean;
  required?: boolean;
}) {
  const radioGroup = useRef<HTMLDivElement>(null);
  const errorId = `${name}-error`;
  const legendId = `${name}-legend`;
  const optionsClasses = cn("flex flex-wrap", pillOptions ? "gap-2" : "gap-x-5 gap-y-1");
  const options = (Object.entries(labels) as [Value, string][]).map(([value, label]) => {
    const id = `${name}-${value}`;
    const attributes = {
      id,
      "aria-invalid": Boolean(error),
      "aria-describedby": error ? errorId : undefined,
    };

    return (
      <Label
        key={value}
        htmlFor={id}
        className={cn(
          "min-h-11 cursor-pointer leading-normal",
          pillOptions &&
            "rounded-4xl border border-input bg-input/30 px-2 py-2 has-data-checked:border-primary has-data-checked:bg-primary/10 sm:px-4",
        )}
      >
        {multiple ? (
          <Checkbox
            {...attributes}
            checked={selected.includes(value)}
            onCheckedChange={() => onSelect(value)}
          />
        ) : (
          <RadioGroupItem {...attributes} value={value} />
        )}
        {label}
      </Label>
    );
  });

  return (
    <fieldset className="m-0 min-w-0 border-0 p-0" aria-describedby={error ? errorId : undefined}>
      <legend id={legendId} className={cn("text-sm font-medium", pillOptions && "mb-2")}>
        {legend}
        {required && <RequiredMark />}
      </legend>
      {multiple ? (
        <div className={optionsClasses}>{options}</div>
      ) : (
        <RadioGroup
          ref={radioGroup}
          aria-labelledby={legendId}
          className={optionsClasses}
          name={name}
          value={selected[0]}
          onValueChange={(value) => onSelect(value as Value)}
        >
          {options}
        </RadioGroup>
      )}
      {onClear && selected[0] && (
        <Button
          type="button"
          variant="ghost"
          className="mt-1 min-h-11"
          aria-label={`Clear ${legend.toLowerCase()}`}
          onClick={() => {
            radioGroup.current?.querySelector<HTMLElement>('[role="radio"]')?.focus();
            onClear();
          }}
        >
          Clear
        </Button>
      )}
      {error && (
        <div className="mt-2">
          <FieldError id={errorId} message={error} />
        </div>
      )}
    </fieldset>
  );
}

export function DetailsFields({ errors }: { errors: StepErrors }) {
  const { draft, update } = useOnboardingDraft();
  return (
    <div className="flex flex-col gap-6">
      <Field id="name" label="Your name" error={errors.name} required>
        <Input
          {...fieldAttributes("name", errors.name)}
          className="h-12 px-5"
          autoComplete="name"
          value={draft.name}
          onChange={(event) => update({ name: event.target.value })}
        />
      </Field>
      <Field id="date-of-birth" label="Date of birth" error={errors.dateOfBirth} required>
        <BirthDatePicker
          {...fieldAttributes("date-of-birth", errors.dateOfBirth)}
          value={draft.dateOfBirth}
          onChange={(dateOfBirth) => update({ dateOfBirth, adultConfirmed: false })}
        />
      </Field>
      <div className="flex flex-col gap-1">
        <Label htmlFor="adult-confirmed" className="min-h-11 cursor-pointer leading-normal">
          <Checkbox
            {...fieldAttributes("adult-confirmed", errors.adultConfirmed)}
            checked={draft.adultConfirmed}
            onCheckedChange={(checked) => update({ adultConfirmed: checked === true })}
          />
          I confirm that I am at least {minAge} years old.
          <RequiredMark />
        </Label>
        <FieldError id="adult-confirmed-error" message={errors.adultConfirmed} />
      </div>
      <Choices
        name="gender"
        legend="Your gender"
        labels={genderLabels}
        selected={[draft.gender]}
        onSelect={(gender) => update({ gender })}
        error={errors.gender}
        pillOptions
      />
    </div>
  );
}

export function PreferenceFields({ errors }: { errors: StepErrors }) {
  const { draft, update } = useOnboardingDraft();
  const { preferences } = draft;
  const ageError = errors.min || errors.max;

  return (
    <div className="flex flex-col gap-6">
      <Choices
        name="preferred-genders"
        legend="Who do you want to date?"
        labels={genderLabels}
        selected={preferences.genders}
        onSelect={(gender) => {
          const genders = preferences.genders.includes(gender)
            ? preferences.genders.filter((selected) => selected !== gender)
            : [...preferences.genders, gender];
          update({ preferences: { ...preferences, genders } });
        }}
        error={errors.preferredGenders}
        multiple
        pillOptions
      />
      <fieldset aria-labelledby="preferred-age-label" className="m-0 min-w-0 border-0 p-0">
        <legend className="w-full">
          <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <span className="text-sm font-medium" id="preferred-age-label">
              Preferred age range
            </span>
            <output
              className="ml-auto rounded-4xl bg-primary/10 px-3 py-1 text-sm font-medium whitespace-nowrap text-primary tabular-nums dark:text-foreground"
              id="preferred-age-value"
            >
              {preferences.ageRange.min}–{preferences.ageRange.max} years
            </output>
          </span>
        </legend>
        <Slider
          className="min-h-11"
          min={minAge}
          max={maxAge}
          step={1}
          value={[preferences.ageRange.min, preferences.ageRange.max]}
          thumbLabels={["Minimum age", "Maximum age"]}
          aria-invalid={Boolean(ageError)}
          aria-describedby={ageError ? "preferred-age-error" : "preferred-age-value"}
          onValueChange={([min, max]) =>
            update((current) => ({
              preferences: { ...current.preferences, ageRange: { min, max } },
            }))
          }
        />
        <div className="flex justify-between text-xs text-muted-foreground" aria-hidden="true">
          <span>{minAge}</span>
          <span>{maxAge}</span>
        </div>
        <FieldError id="preferred-age-error" message={ageError} />
      </fieldset>
      <Choices
        name="relationship-intention"
        legend="Relationship intention"
        labels={intentionLabels}
        selected={[draft.relationshipIntention]}
        onSelect={(relationshipIntention) => update({ relationshipIntention })}
        onClear={() => update({ relationshipIntention: "" })}
        pillOptions
        required={false}
      />
      <AboutFields errors={errors} />
    </div>
  );
}

function AboutFields({ errors }: { errors: StepErrors }) {
  const { draft, update } = useOnboardingDraft();
  const bioCount = `${[...draft.bio].length} / ${maxBioLength} characters`;

  return (
    <>
      <Field id="bio" label="Bio" hint={bioCount} error={errors.bio}>
        <Textarea
          {...fieldAttributes("bio", errors.bio, bioCount)}
          rows={4}
          placeholder="A little about you and what you enjoy."
          value={draft.bio}
          onChange={(event) => update({ bio: event.target.value })}
        />
      </Field>
      <Choices
        name="interests"
        legend="Interests"
        labels={interestLabels}
        selected={draft.interests}
        onSelect={(interest) =>
          update((current) => ({
            interests: current.interests.includes(interest)
              ? current.interests.filter((selected) => selected !== interest)
              : [...current.interests, interest],
          }))
        }
        multiple
        pillOptions
        required={false}
      />
    </>
  );
}
