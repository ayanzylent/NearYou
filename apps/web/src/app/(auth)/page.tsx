import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SessionRenewal } from "@/components/auth/session-renewal";
import { SignInView } from "@/components/auth/sign-in-view";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { Button } from "@/components/ui/button";
import { accountHome, getPageSession } from "@/lib/auth-server";

export const metadata: Metadata = {
  title: "Create your account",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ signInError?: string }>;
}) {
  const [session, { signInError }] = await Promise.all([
    getPageSession().catch(() => undefined),
    searchParams,
  ]);
  if (session) {
    const home = accountHome(session);
    if (home !== "/") redirect(home);
  }

  return (
    <main className="mx-auto flex w-full max-w-[400px] flex-1 flex-col min-[600px]:max-w-[388px] min-[1024px]:justify-center">
      {session ? (
        <section className="grid justify-items-center gap-4 py-10 text-center">
          <SessionRenewal />
          <h1 className="text-2xl font-semibold">Your account is restricted</h1>
          <p className="text-muted-foreground">
            Staff tools are unavailable while your account is restricted.
          </p>
          <SignOutButton />
        </section>
      ) : (
        <SignInView returnError={Boolean(signInError)} />
      )}
      {session === undefined && (
        <form action="/" className="grid justify-items-center gap-3 pb-6 text-center">
          <p role="alert">We couldn’t verify your session.</p>
          <Button type="submit" variant="outline">
            Try again
          </Button>
        </form>
      )}
    </main>
  );
}
