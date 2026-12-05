import "server-only";

import { type Role, roles } from "@dating/constants";
import { getSessionCookie } from "better-auth/cookies";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { type OnboardingSnapshot, onboardingPath } from "@/components/onboarding/onboarding-api";
import { ApiError } from "./member-api";

export type PageSession = {
  user: {
    id: string;
    role: Role;
    status: string;
    name?: string;
    email?: string;
    image?: string;
  };
};

function isRole(value: unknown): value is Role {
  return typeof value === "string" && (roles as readonly string[]).includes(value);
}

async function fetchPageApi(path: string, requestHeaders: Headers) {
  const api = new URL(process.env.API_INTERNAL_URL ?? "http://127.0.0.1:3001");
  if (!["http:", "https:"].includes(api.protocol) || api.href !== `${api.origin}/`) {
    throw new Error("API_INTERNAL_URL must be an HTTP or HTTPS origin.");
  }
  return fetch(`${api.origin}${path}`, {
    headers: { cookie: requestHeaders.get("cookie") ?? "" },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
}

export const getPageSession = cache(async (): Promise<PageSession | null> => {
  const requestHeaders = await headers();
  if (!getSessionCookie(requestHeaders)) return null;

  const response = await fetchPageApi("/api/auth/get-session", requestHeaders);
  if (response.status === 401) return null;
  if (!response.ok) throw new Error("Could not verify your session.");

  const session: {
    user?: {
      id?: unknown;
      role?: unknown;
      status?: unknown;
      name?: unknown;
      email?: unknown;
      image?: unknown;
    };
  } | null = await response.json();
  if (session === null) return null;
  const { id, role, name, email, image } = session.user ?? {};
  const status = session.user?.status ?? "active";
  if (typeof id !== "string" || !id || !isRole(role) || typeof status !== "string") {
    throw new Error("Could not verify your session.");
  }
  return {
    user: {
      id,
      role,
      status,
      ...(typeof name === "string" && name.trim() && { name: name.trim() }),
      ...(typeof email === "string" && email.trim() && { email: email.trim() }),
      ...(typeof image === "string" && image.trim() && { image: image.trim() }),
    },
  };
});

export async function requirePageSession() {
  const session = await getPageSession();
  if (!session) redirect("/");
  return session;
}

export const getPageOnboarding = cache(() =>
  getPageApi<OnboardingSnapshot>(onboardingPath).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 403) redirect("/");
    throw error;
  }),
);

export function accountHome({ user }: PageSession) {
  if (user.role !== "member") return user.status === "active" ? "/staff/profile-reviews" : "/";
  return user.status === "approved" ? "/chats" : "/onboarding";
}

export async function requireMemberPage() {
  const session = await requirePageSession();
  const home = accountHome(session);
  if (home !== "/chats") redirect(home);
  return session;
}

export async function requireStaffPage() {
  const session = await requirePageSession();
  const home = accountHome(session);
  if (home !== "/staff/profile-reviews") redirect(home);
  return session;
}

export async function requireAdminPage() {
  const session = await requireStaffPage();
  if (session.user.role !== "admin") redirect("/staff/profile-reviews");
  return session;
}

export async function getPageApi<T>(path: string): Promise<T> {
  const response = await fetchPageApi(`/api/v1/${path}`, await headers());
  const result: { success: true; data: T } | { success: false; error: string } | undefined =
    await response.json().catch(() => undefined);
  if (response.status === 401) redirect("/");
  if (!response.ok || !result?.success) {
    throw new ApiError(response.status, result?.success === false ? result.error : "UNAVAILABLE");
  }
  return result.data;
}
