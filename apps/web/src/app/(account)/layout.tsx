import type { ReactNode } from "react";
import { SessionRenewal } from "@/components/auth/session-renewal";
import { DatingBrand } from "@/components/public-page/dating-brand";

export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <div
      data-account-layout
      className="mx-auto flex min-h-dvh w-[calc(100%-48px)] max-w-[1056px] flex-col [@media(max-width:370px)]:w-[calc(100%-40px)] min-[600px]:w-[calc(100%-60px)] min-[1024px]:w-[calc(100%-64px)]"
    >
      <header className="flex items-center pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-3">
        <DatingBrand linkHome />
      </header>
      <main className="mx-auto flex w-full flex-1 flex-col min-[768px]:max-w-[448px] min-[768px]:pt-6 min-[1024px]:max-w-[520px]">
        <SessionRenewal />
        {children}
      </main>
    </div>
  );
}
