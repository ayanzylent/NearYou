"use client";

import { Home, Inbox, MessageCircle, User } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { AppBrand } from "@/components/brand/app-brand";
import { MemberSessionProvider } from "./member-session";

const sections = [
  { href: "/discover", label: "Home", icon: Home },
  { href: "/chats", label: "Chats", icon: MessageCircle },
  { href: "/invites", label: "Invites", icon: Inbox },
  { href: "/account", label: "Profile", icon: User },
] as const;

function isSectionActive(path: string, href: string) {
  return path === href || path.startsWith(`${href}/`);
}

function DesktopSidebar({ path }: { path: string }) {
  return (
    <aside className="hidden min-h-0 flex-col border-r bg-background px-2.5 py-4 lg:flex">
      <div className="mb-5 px-1">
        <AppBrand href="/discover" />
      </div>
      <nav aria-label="Member navigation" className="flex flex-1 flex-col gap-1 overflow-y-auto">
        {sections.map(({ href, label, icon: Icon }) => {
          const active = isSectionActive(path, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-10 items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring ${active ? "bg-primary/10 font-semibold text-primary" : "text-muted-foreground hover:text-foreground"}`}
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{label}</span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}

function MobileNavigation({ path }: { path: string }) {
  return (
    <nav
      aria-label="Member navigation"
      className="grid grid-cols-4 items-center border-t bg-background px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] lg:hidden"
    >
      {sections.map(({ href, label, icon: Icon }) => {
        const active = isSectionActive(path, href);
        return (
          <Link
            key={href}
            href={href}
            aria-label={label}
            aria-current={active ? "page" : undefined}
            title={label}
            className="flex min-h-12 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <Icon
              className={`size-6 shrink-0 ${active ? "text-primary" : ""}`}
              aria-hidden="true"
            />
          </Link>
        );
      })}
    </nav>
  );
}

export function MemberShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const inThread = path.startsWith("/chats/");
  return (
    <MemberSessionProvider>
      <div
        className={`fixed inset-x-0 top-0 grid h-dvh min-w-0 grid-cols-1 overflow-hidden bg-background lg:grid-cols-[11.5rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] ${inThread ? "grid-rows-[minmax(0,1fr)]" : "grid-rows-[auto_minmax(0,1fr)_auto]"}`}
      >
        {!inThread && (
          <header className="flex min-h-15 items-center border-b bg-background px-4 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 lg:hidden">
            <AppBrand href="/discover" />
          </header>
        )}
        <DesktopSidebar path={path} />
        <main className="mx-auto grid min-h-0 w-full min-w-0 max-w-md lg:max-w-none">
          {children}
        </main>
        {!inThread && <MobileNavigation path={path} />}
      </div>
    </MemberSessionProvider>
  );
}
