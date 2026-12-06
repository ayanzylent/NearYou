"use client";

import { LogOut } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

export function SignOutButton({ iconOnly = false }: { iconOnly?: boolean }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  async function signOut() {
    setPending(true);
    setError(false);
    try {
      const { error } = await authClient.signOut();
      if (error) throw new Error("Could not sign out");
      window.location.assign("/");
    } catch {
      setPending(false);
      setError(true);
    }
  }

  return (
    <div className="flex flex-col items-center">
      <Button
        type="button"
        variant="ghost"
        size={iconOnly ? "icon" : "default"}
        disabled={pending}
        aria-label="Sign out"
        title={iconOnly ? "Sign out" : undefined}
        onClick={() => void signOut()}
      >
        <LogOut className="size-5" aria-hidden="true" />
        {!iconOnly && (pending ? "Signing out…" : "Sign out")}
      </Button>
      {error && (
        <span role="alert" className="text-xs text-destructive">
          Sign-out failed.
        </span>
      )}
    </div>
  );
}
