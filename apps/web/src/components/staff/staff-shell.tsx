"use client";

import { appConstants, type Role } from "@nearyou/constants";
import {
  ChevronsUpDown,
  Flag,
  LogOut,
  type LucideIcon,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  Fragment,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { AppBrand, BrandMark, BrandWordmark } from "@/components/brand/app-brand";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { authClient, type ClientSessionUser } from "@/lib/auth-client";
import { ApiError, memberApi } from "@/lib/member-api";
import { initialsFor } from "./staff-display";

export type StaffCounts = {
  pendingReviews: number;
  openReports: number;
};

type StaffCountsContextValue = StaffCounts & {
  setPendingReviews: (count: number | ((current: number) => number)) => void;
  setOpenReports: (count: number | ((current: number) => number)) => void;
};

const StaffCountsContext = createContext<StaffCountsContextValue | null>(null);

export function useStaffCounts() {
  const value = useContext(StaffCountsContext);
  if (!value) {
    throw new Error("useStaffCounts must be used inside StaffShell.");
  }
  return value;
}

type StaffUser = ClientSessionUser;

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
};

type NavGroup = {
  label: string;
  items: NavItem[];
};

type Crumb = {
  label: string;
  href?: string;
};

function roleLabel(role: Role) {
  return role === "admin" ? "Admin" : "Staff";
}

function buildBreadcrumbs(pathname: string): Crumb[] {
  if (pathname === "/staff/profile-reviews") {
    return [{ label: "Moderation" }, { label: "Profile reviews" }];
  }
  if (pathname.startsWith("/staff/profile-reviews/")) {
    return [
      { label: "Moderation" },
      { label: "Profile reviews", href: "/staff/profile-reviews" },
      { label: "Review detail" },
    ];
  }
  if (pathname.startsWith("/staff/chat-reports")) {
    return [{ label: "Moderation" }, { label: "Chat reports" }];
  }
  if (pathname.startsWith("/staff/users")) {
    return [{ label: "Administration" }, { label: "Member moderation" }];
  }
  if (pathname.startsWith("/staff/team")) {
    return [{ label: "Administration" }, { label: "Manage staff" }];
  }
  return [{ label: "Staff" }];
}

function NavUser({ user }: { user: StaffUser }) {
  const { isMobile } = useSidebar();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState(false);

  const displayName = user.name || `${roleLabel(user.role)} account`;
  const displayEmail = user.email || user.id;
  const initials = initialsFor(user.name, user.email || user.role);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    setSignOutError(false);
    try {
      const { error } = await authClient.signOut();
      if (error) throw new Error("Could not sign out");
      window.location.assign("/");
    } catch {
      setSigningOut(false);
      setSignOutError(true);
    }
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              <Avatar className="size-8 rounded-lg">
                {user.image && (
                  <AvatarImage src={user.image} alt={displayName} referrerPolicy="no-referrer" />
                )}
                <AvatarFallback className="rounded-lg bg-primary/12 text-xs font-semibold text-primary">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">{displayName}</span>
                <span className="truncate text-xs text-muted-foreground">{displayEmail}</span>
              </div>
              <ChevronsUpDown className="ml-auto size-4" aria-hidden="true" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-xl"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuLabel className="p-0 font-normal">
              <div className="flex items-center gap-2.5 px-2 py-2 text-left text-sm">
                <Avatar className="size-8 rounded-lg">
                  {user.image && (
                    <AvatarImage src={user.image} alt={displayName} referrerPolicy="no-referrer" />
                  )}
                  <AvatarFallback className="rounded-lg bg-primary/12 text-xs font-semibold text-primary">
                    {initials}
                  </AvatarFallback>
                </Avatar>
                <div className="grid min-w-0 flex-1 leading-tight">
                  <span className="truncate font-medium">{displayName}</span>
                  <span className="truncate text-xs text-muted-foreground">{displayEmail}</span>
                </div>
                <Badge variant={user.role === "admin" ? "secondary" : "outline"}>
                  {roleLabel(user.role)}
                </Badge>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={signingOut}
              onSelect={(event) => {
                event.preventDefault();
                void handleSignOut();
              }}
            >
              <LogOut aria-hidden="true" />
              <span>{signingOut ? "Signing out…" : "Sign out"}</span>
            </DropdownMenuItem>
            {signOutError && (
              <p role="alert" className="px-2 py-1 text-xs text-destructive">
                Sign-out failed. Try again.
              </p>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

function StaffSidebar({ user }: { user: StaffUser }) {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  const { pendingReviews, openReports } = useStaffCounts();

  const navGroups: NavGroup[] = [
    {
      label: "Moderation",
      items: [
        {
          href: "/staff/profile-reviews",
          label: "Profile reviews",
          icon: UserCheck,
          badge: pendingReviews > 0 ? pendingReviews : undefined,
        },
        {
          href: "/staff/chat-reports",
          label: "Chat reports",
          icon: Flag,
          badge: openReports > 0 ? openReports : undefined,
        },
      ],
    },
    ...(user.role === "admin"
      ? [
          {
            label: "Administration",
            items: [
              {
                href: "/staff/users",
                label: "Member moderation",
                icon: Users,
              },
              {
                href: "/staff/team",
                label: "Manage staff",
                icon: ShieldCheck,
              },
            ],
          },
        ]
      : []),
  ];

  return (
    <Sidebar collapsible="icon" variant="sidebar">
      <SidebarHeader className="py-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              asChild
              tooltip={appConstants.staffHomeTooltip}
              className="h-auto px-2 py-1 hover:bg-transparent active:bg-transparent"
            >
              <Link
                href="/staff/profile-reviews"
                prefetch={false}
                onClick={() => setOpenMobile(false)}
                className="gap-2.25! text-foreground"
              >
                <BrandMark className="group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:rounded-[0.6875rem]" />
                <BrandWordmark className="text-[1.5625rem]! group-data-[collapsible=icon]:hidden" />
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {navGroups.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => {
                  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                  const Icon = item.icon;
                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        asChild
                        isActive={active}
                        tooltip={item.label}
                        className="data-[active=true]:bg-primary/10 data-[active=true]:font-semibold data-[active=true]:text-primary"
                      >
                        <Link
                          href={item.href}
                          prefetch={false}
                          aria-current={active ? "page" : undefined}
                          onClick={() => setOpenMobile(false)}
                        >
                          <Icon aria-hidden="true" />
                          <span>{item.label}</span>
                        </Link>
                      </SidebarMenuButton>
                      {item.badge !== undefined && (
                        <SidebarMenuBadge
                          className={
                            active
                              ? "rounded-full bg-primary/15 px-1.5 text-primary"
                              : "rounded-full bg-muted px-1.5 text-muted-foreground"
                          }
                        >
                          {item.badge > 99 ? "99+" : item.badge}
                        </SidebarMenuBadge>
                      )}
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter>
        <NavUser user={user} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

export function StaffShell({
  user,
  defaultOpen,
  children,
}: {
  user: StaffUser;
  defaultOpen: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pendingReviews, setPendingReviews] = useState(0);
  const [openReports, setOpenReports] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([
      memberApi<{ pending: number }>("admin/reviews/count", { signal: controller.signal }),
      memberApi<{ open: number }>("admin/chat-reports/count", { signal: controller.signal }),
    ])
      .then(([reviewsCount, reportsCount]) => {
        if (controller.signal.aborted) return;
        setPendingReviews(reviewsCount.pending);
        setOpenReports(reportsCount.open);
      })
      .catch((problem: unknown) => {
        if (controller.signal.aborted) return;
        if (problem instanceof ApiError && (problem.status === 401 || problem.status === 403)) {
          router.replace("/");
        }
      });
    return () => controller.abort();
  }, [router]);

  const countsValue = useMemo<StaffCountsContextValue>(
    () => ({
      pendingReviews,
      openReports,
      setPendingReviews,
      setOpenReports,
    }),
    [pendingReviews, openReports],
  );

  const crumbs = buildBreadcrumbs(pathname);

  return (
    <TooltipProvider delayDuration={0}>
      <StaffCountsContext.Provider value={countsValue}>
        <SidebarProvider defaultOpen={defaultOpen}>
          <StaffSidebar user={user} />
          <SidebarInset className="min-w-0">
            <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b bg-background/95 px-4 backdrop-blur-xs sm:px-6">
              <div className="flex min-w-0 items-center gap-2">
                <SidebarTrigger className="-ml-1 shrink-0" />
                <Separator orientation="vertical" className="mr-1 h-4 shrink-0" />
                <AppBrand
                  href="/staff/profile-reviews"
                  ariaLabel={appConstants.staffHomeTooltip}
                  className="md:hidden"
                />
                <Breadcrumb className="min-w-0">
                  <BreadcrumbList className="flex-nowrap">
                    {crumbs.map((crumb, index) => {
                      const isLast = index === crumbs.length - 1;
                      const hideOnNarrow = !isLast;
                      return (
                        <Fragment key={crumb.label}>
                          {index > 0 && (
                            <BreadcrumbSeparator
                              className={
                                hideOnNarrow && index === 1 ? "hidden sm:block" : undefined
                              }
                            />
                          )}
                          <BreadcrumbItem
                            className={
                              hideOnNarrow && index === 0 ? "hidden sm:inline-flex" : "min-w-0"
                            }
                          >
                            {crumb.href && !isLast ? (
                              <BreadcrumbLink asChild>
                                <Link href={crumb.href} prefetch={false} className="truncate">
                                  {crumb.label}
                                </Link>
                              </BreadcrumbLink>
                            ) : isLast ? (
                              <BreadcrumbPage className="truncate font-medium">
                                {crumb.label}
                              </BreadcrumbPage>
                            ) : (
                              <span className="truncate">{crumb.label}</span>
                            )}
                          </BreadcrumbItem>
                        </Fragment>
                      );
                    })}
                  </BreadcrumbList>
                </Breadcrumb>
              </div>
              <Badge variant={user.role === "admin" ? "secondary" : "outline"} className="shrink-0">
                {roleLabel(user.role)}
              </Badge>
            </header>
            <main className="flex-1 p-4 sm:p-6 lg:p-8">
              <div className="mx-auto w-full max-w-6xl">{children}</div>
            </main>
          </SidebarInset>
        </SidebarProvider>
      </StaffCountsContext.Provider>
    </TooltipProvider>
  );
}
