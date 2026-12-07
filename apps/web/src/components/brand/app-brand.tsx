import { appConstants } from "@nearyou/constants";
import { Heart } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

const brandClasses =
  "flex w-fit shrink-0 items-center gap-2.25 rounded-lg text-[1.5625rem]/[1.4] font-[650] tracking-[-0.08125rem] text-foreground";

/** Renders the centralized brand icon mark (swap here when custom logo artwork is ready). */
export function BrandMark({
  className,
  iconClassName,
  strokeWidth = 2,
}: {
  className?: string;
  iconClassName?: string;
  strokeWidth?: number;
}) {
  return (
    <span
      className={cn(
        "grid size-8.75 shrink-0 place-items-center rounded-[0.75rem] bg-primary text-primary-foreground",
        className,
      )}
      aria-hidden="true"
    >
      <Heart className={cn("size-[19px]", iconClassName)} strokeWidth={strokeWidth} />
    </span>
  );
}

/** Renders the centralized application wordmark derived from `appConstants.name`. */
export function BrandWordmark({ className }: { className?: string }) {
  return (
    <span className={className}>
      {appConstants.name}
      <span className="text-primary">.</span>
    </span>
  );
}

/** Full horizontal brand lockup for public and account-setup layouts. */
export function AppBrand({ linkHome = false }: { linkHome?: boolean }) {
  const lockup = (
    <>
      <BrandMark strokeWidth={2.2} />
      <BrandWordmark />
    </>
  );

  return linkHome ? (
    <Link
      className={cn(
        brandClasses,
        "min-h-11 no-underline focus-visible:outline-2 focus-visible:outline-offset-[5px] focus-visible:outline-ring",
      )}
      href="/"
      aria-label={appConstants.homeAriaLabel}
    >
      {lockup}
    </Link>
  ) : (
    <div className={brandClasses}>{lockup}</div>
  );
}
