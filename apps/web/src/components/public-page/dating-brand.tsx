import { Heart } from "lucide-react";
import Link from "next/link";

const brandClasses =
  "flex w-fit shrink-0 items-center gap-2.25 rounded-lg text-[1.5625rem]/[1.4] font-[650] tracking-[-0.08125rem] text-foreground";

export function DatingBrand({ linkHome = false }: { linkHome?: boolean }) {
  const wordmark = (
    <>
      <span
        className="grid size-8.75 shrink-0 place-items-center rounded-[0.75rem] bg-primary text-primary-foreground"
        aria-hidden="true"
      >
        <Heart size={19} strokeWidth={2.2} />
      </span>
      <span>
        dating<span className="text-primary">.</span>
      </span>
    </>
  );

  return linkHome ? (
    <Link
      className={`${brandClasses} min-h-11 no-underline focus-visible:outline-2 focus-visible:outline-offset-[5px] focus-visible:outline-ring`}
      href="/"
      aria-label="Dating home"
    >
      {wordmark}
    </Link>
  ) : (
    <div className={brandClasses}>{wordmark}</div>
  );
}
