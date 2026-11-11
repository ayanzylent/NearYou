import type { ReactNode } from "react";
import { DatingBrand } from "@/components/public-page/dating-brand";

export default function OnboardingLayout({ children }: { children: ReactNode }) {
  return (
    <div
      data-account-layout
      className="mx-auto flex min-h-dvh w-[calc(100%-48px)] max-w-[1056px] flex-col [@media(max-width:370px)]:w-[calc(100%-40px)] min-[600px]:w-[calc(100%-60px)] min-[1024px]:w-[calc(100%-64px)]"
    >
      <header className="flex items-center pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-3">
        <DatingBrand linkHome />
      </header>
      {children}
    </div>
  );
}
