"use client";

import { Heart, MessageCircle, Sparkles } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { MemberSessionProvider } from "./member-session";

const sections = [
  { href: "/discover", label: "Discover", icon: Sparkles },
  { href: "/chats", label: "Chats", icon: MessageCircle },
] as const;

function MemberNavigation({ desktop }: { desktop?: boolean }) {
  const path = usePathname();
  return (
    <nav
      aria-label="Member navigation"
      className={
        desktop
          ? "hidden min-h-0 flex-col items-center gap-6 overflow-y-auto border-r px-2 py-6 lg:flex"
          : "grid grid-cols-3 items-center border-t bg-background px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden"
      }
    >
      {desktop && (
        <Link
          href="/discover"
          aria-label="Dating home"
          className="grid size-10 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground"
        >
          <Heart className="size-5" aria-hidden="true" />
        </Link>
      )}
      {sections.map(({ href, label, icon: Icon }) => {
        const active = path === href || path.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            title={label}
            className={`flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1 text-xs hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring lg:size-11 ${active ? "bg-primary/10 font-semibold text-primary" : "text-muted-foreground"}`}
          >
            <Icon className="size-5 shrink-0" aria-hidden="true" />
            <span className="lg:sr-only">{label}</span>
          </Link>
        );
      })}
      <div className={desktop ? "mt-auto" : "justify-self-center"}>
        <SignOutButton iconOnly />
      </div>
    </nav>
  );
}

export function MemberShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const inThread = path.startsWith("/chats/") && path !== "/chats/requests";
  return (
    <MemberSessionProvider>
      <div className="fixed inset-x-0 top-0 grid h-dvh min-w-0 grid-cols-1 grid-rows-[minmax(0,1fr)_auto] overflow-hidden bg-background lg:grid-cols-[4.75rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
        <MemberNavigation desktop />
        <main className="mx-auto grid min-h-0 w-full min-w-0 max-w-md lg:max-w-none">
          {children}
        </main>
        {!inThread && <MemberNavigation />}
      </div>
    </MemberSessionProvider>
  );
}
