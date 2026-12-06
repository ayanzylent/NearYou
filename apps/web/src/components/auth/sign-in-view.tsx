"use client";

import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { WelcomePortraits } from "./welcome-portraits";

function GoogleMark() {
  return (
    <svg
      className="size-6 justify-self-end"
      aria-hidden="true"
      width="24"
      height="24"
      viewBox="0 0 48 48"
      fill="none"
    >
      <path
        fill="#4285F4"
        d="M43.61 24.46c0-1.36-.12-2.66-.35-3.91H24v7.4h11a9.4 9.4 0 0 1-4.08 6.16v5.12h6.61c3.87-3.57 6.08-8.83 6.08-14.77Z"
      />
      <path
        fill="#34A853"
        d="M24 44c5.51 0 10.13-1.83 13.51-4.97l-6.61-5.12c-1.83 1.23-4.18 1.97-6.9 1.97-5.32 0-9.83-3.59-11.44-8.42H5.74v5.28A20 20 0 0 0 24 44Z"
      />
      <path
        fill="#FBBC05"
        d="M12.56 27.46a12 12 0 0 1 0-6.92v-5.28H5.74a20 20 0 0 0 0 17.48l6.82-5.28Z"
      />
      <path
        fill="#EA4335"
        d="M24 12.12c3 0 5.67 1.03 7.8 3.06l5.85-5.85A19.6 19.6 0 0 0 24 4 20 20 0 0 0 5.74 15.26l6.82 5.28c1.61-4.83 6.12-8.42 11.44-8.42Z"
      />
    </svg>
  );
}

export function SignInView({ returnError = false }: { returnError?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(returnError);

  async function signIn() {
    setBusy(true);
    setError(false);
    try {
      const { data, error } = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/",
        errorCallbackURL: "/?signInError=1",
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
        <GoogleMark />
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
