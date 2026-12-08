import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) return NextResponse.redirect(new URL("/", request.url));
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/onboarding/:path*",
    "/review/:path*",
    "/suspended/:path*",
    "/banned/:path*",
    "/discover/:path*",
    "/invites/:path*",
    "/chats/:path*",
    "/account/:path*",
    "/staff/:path*",
  ],
};
