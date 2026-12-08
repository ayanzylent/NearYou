import { appConstants } from "@nearyou/constants";
import Link from "next/link";
import { cn } from "@/lib/utils";

const brandClasses =
  "flex w-fit shrink-0 items-center gap-2.25 rounded-lg text-[1.5625rem]/[1.4] text-foreground";

function splitBrandName(name: string) {
  const parts = name
    .trim()
    .split(/(?=[A-Z])/)
    .filter(Boolean);
  if (parts.length <= 1) return { lead: name.trim(), accent: "" };
  const accent = parts.pop() ?? "";
  return { lead: parts.join(""), accent };
}

/** Renders the centralized Twin Embrace brand icon mark with fixed 34% squircle radius and 62% glyph ratio. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "grid size-8.75 shrink-0 place-items-center rounded-[0.75rem] bg-primary text-primary-foreground",
        className,
      )}
      aria-hidden="true"
    >
      <svg className="size-[62%]!" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <line
          x1="7.2"
          y1="9.6"
          x2="12"
          y2="14.4"
          stroke="currentColor"
          strokeWidth="7.4"
          strokeLinecap="round"
          strokeOpacity="0.68"
        />
        <line
          x1="16.8"
          y1="9.6"
          x2="12"
          y2="14.4"
          stroke="currentColor"
          strokeWidth="7.4"
          strokeLinecap="round"
          strokeOpacity="0.68"
        />
      </svg>
    </span>
  );
}

/** Renders the centralized application wordmark derived from `appConstants.name`. */
export function BrandWordmark({ className }: { className?: string }) {
  const { lead, accent } = splitBrandName(appConstants.name);
  return (
    <span
      className={cn(
        "inline-block text-[1.5625rem]/[1.4] whitespace-nowrap text-foreground",
        className,
      )}
    >
      <span className="font-semibold tracking-[-0.04em]">{lead}</span>
      {accent && (
        <span className="ml-[0.04em] font-brand-serif font-medium italic tracking-[-0.01em] text-primary">
          {accent}
        </span>
      )}
    </span>
  );
}

/** Full horizontal brand lockup shared identically across public, onboarding, member, and staff layouts. */
export function AppBrand({
  linkHome = false,
  href = "/",
  ariaLabel = appConstants.homeAriaLabel,
  className,
}: {
  linkHome?: boolean;
  href?: string;
  ariaLabel?: string;
  className?: string;
}) {
  const lockup = (
    <>
      <BrandMark />
      <BrandWordmark />
    </>
  );

  return linkHome || href !== "/" ? (
    <Link
      className={cn(
        brandClasses,
        "min-h-11 no-underline focus-visible:outline-2 focus-visible:outline-offset-[5px] focus-visible:outline-ring",
        className,
      )}
      href={href}
      aria-label={ariaLabel}
    >
      {lockup}
    </Link>
  ) : (
    <div className={cn(brandClasses, className)}>{lockup}</div>
  );
}
