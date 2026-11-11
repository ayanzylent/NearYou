"use client";

import { ArrowRight, Heart } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const portraits = [
  { src: "/images/member-profile.jpg", crop: "object-[center_38%]" },
  { src: "/images/chat-ananya.jpg", crop: "object-[center_35%]" },
  { src: "/images/chat-meera.jpg", crop: "object-[center_45%]" },
] as const;

const orbit = "pointer-events-none absolute left-1/2 -translate-x-1/2 rounded-full border";
const dot = "pointer-events-none absolute rounded-full bg-primary";
const card = cn(
  "pointer-events-none absolute inset-0 overflow-hidden rounded-[13px] bg-[color-mix(in_oklch,var(--primary)_10%,var(--muted))]",
  "[box-shadow:0_0_0_1px_#ffffffa0,0_14px_35px_#00000012]",
  "motion-safe:transition-transform motion-safe:duration-[210ms] motion-safe:ease-[cubic-bezier(0.2,0.7,0.3,1)]",
);
const cardLayers = [
  "z-3 [transform:translate(0,0)]",
  cn(
    "z-2 [transform:translate(8px,3px)_rotate(4deg)_scale(0.98)]",
    "group-has-[button:is(:focus-visible,:active)]:[transform:translate(17px,4px)_rotate(8deg)_scale(0.98)]",
    "[@media(hover:hover)]:group-has-[button:hover]:[transform:translate(17px,4px)_rotate(8deg)_scale(0.98)]",
  ),
  "z-1 [transform:translate(14px,7px)_rotate(7deg)_scale(0.96)]",
] as const;

export function WelcomePortraits() {
  const [activeIndex, setActiveIndex] = useState(0);

  return (
    <figure
      className="relative isolate mx-auto my-[15px] h-[290px] w-[min(100%,340px)] flex-none overflow-x-clip min-[600px]:mt-[23px] min-[600px]:h-[310px] [@media(max-width:370px)]:h-[250px]"
      aria-label="Sample portraits"
    >
      <span
        className={cn(
          orbit,
          "top-[5px] aspect-square w-[min(100%,275px)] border-[color-mix(in_oklch,var(--primary)_18%,var(--border))] [@media(max-width:370px)]:w-[min(100%,240px)]",
        )}
        aria-hidden="true"
      />
      <span
        className={cn(
          orbit,
          "top-[27px] aspect-[305/235] w-[min(98%,305px)] -rotate-[32deg] border-dashed border-[color-mix(in_oklch,var(--primary)_18%,transparent)]",
          "[@media(max-width:370px)]:aspect-[265/205] [@media(max-width:370px)]:w-[min(98%,265px)]",
        )}
        aria-hidden="true"
      />
      <div className="group absolute top-[17px] left-1/2 h-[244px] w-[188px] -translate-x-1/2 -rotate-6 min-[600px]:h-[264px] min-[600px]:w-[205px] [@media(max-width:370px)]:h-[214px] [@media(max-width:370px)]:w-[165px]">
        {portraits.map((portrait, index) => {
          const layer = (index - activeIndex + portraits.length) % portraits.length;
          return (
            <div key={portrait.src} className={cn(card, cardLayers[layer])} aria-hidden="true">
              <Image
                src={portrait.src}
                alt=""
                fill
                sizes="(max-width: 370px) 165px, (min-width: 600px) 205px, 188px"
                loading="eager"
                className={cn("object-cover", portrait.crop)}
              />
            </div>
          );
        })}
        <Button
          type="button"
          variant="outline"
          size="icon"
          className={cn(
            "absolute right-[10px] bottom-[10px] z-4 size-[44px] cursor-pointer touch-manipulation border-[#ffffffc9] bg-[#fffffff2] p-0 text-[#0a0a0a]",
            "hover:bg-white hover:text-[#0a0a0a] focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-primary motion-reduce:transition-none motion-reduce:active:translate-none",
          )}
          aria-label="Next portrait"
          onClick={() => setActiveIndex((index) => (index + 1) % portraits.length)}
        >
          <ArrowRight aria-hidden="true" className="size-[18px]" />
        </Button>
        <span className="sr-only" role="status">
          Portrait {activeIndex + 1} of {portraits.length}
        </span>
      </div>
      <span
        className={cn(
          "pointer-events-none absolute top-[33px] right-[12px] grid h-[69px] w-[63px] rotate-[10deg] place-items-center rounded-[19px] border",
          "border-[color-mix(in_oklch,var(--primary)_18%,transparent)] bg-[color-mix(in_oklch,var(--primary)_11%,var(--background))] text-primary",
          "[@media(max-width:370px)]:right-[3px] [@media(max-width:370px)]:h-[57px] [@media(max-width:370px)]:w-[54px]",
        )}
        aria-hidden="true"
      >
        <Heart size={27} strokeWidth={1.5} fill="currentColor" />
      </span>
      <span
        className={cn(dot, "top-[81px] left-[15px] size-[7px] opacity-45")}
        aria-hidden="true"
      />
      <span
        className={cn(dot, "right-[26px] bottom-[39px] size-[5px] opacity-65")}
        aria-hidden="true"
      />
    </figure>
  );
}
