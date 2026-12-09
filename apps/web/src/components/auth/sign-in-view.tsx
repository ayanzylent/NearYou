"use client";

import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { GoogleMark } from "./provider-icons";
import { WelcomePortraits } from "./welcome-portraits";

export function SignInView({ returnError = false }: { returnError?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(returnError);

  async function signIn() {
    setBusy(true);
    setError(false);
    try {
      const { data, error } = await authClient.signIn.social({
        provider: "google",
        callbackURL: new URL("/", window.location.origin).toString(),
        errorCallbackURL: new URL("/?signInError=1", window.location.origin).toString(),
        disableRedirect: true,
      });
      if (error || !data?.url) throw new Error("Could not start sign-in");
      window.location.assign(data.url);
    } catch {
      setError(true);
      setBusy(false);
    }
  }

  return (
    <section
      className="flex w-full flex-col items-center pb-[max(40px,env(safe-area-inset-bottom))] text-base min-[1024px]:pb-8"
      aria-label="Account setup"
    >
      <WelcomePortraits />
      <div className="w-full text-center">
        <h1 className="mb-[15px] text-[2rem] leading-[1.06] font-semibold tracking-[-0.065em] min-[1024px]:text-[3rem]">
          Meet someone
          <br />
          <span className="text-primary">nearby.</span>
        </h1>
        <p className="m-0 text-[1rem] text-muted-foreground leading-[1.75]">
          A thoughtful introduction.
          <br />A real connection. A plan for this week.
        </p>
      </div>
      <Button
        type="button"
        onClick={() => void signIn()}
        disabled={busy}
        variant="outline"
        size="lg"
        className="mt-4.5 grid h-auto min-h-[50px] w-full grid-cols-[minmax(1.5rem,1fr)_minmax(0,max-content)_minmax(1.5rem,1fr)] gap-2 px-2 py-3 text-base whitespace-normal min-[1024px]:mt-6"
      >
        <GoogleMark className="size-6 justify-self-end" />
        <span className="text-center">{busy ? "Connecting…" : "Continue with Google"}</span>
        <ArrowRight className="justify-self-end" aria-hidden="true" />
      </Button>
      {error && (
        <p role="alert" className="mt-3 text-center text-sm text-destructive">
          Couldn’t sign in with Google. Please try again.
        </p>
      )}
    </section>
  );
}
