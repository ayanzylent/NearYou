"use client";

import { LogOut } from "lucide-react";
import { type ComponentProps, useState } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

type ButtonProps = ComponentProps<typeof Button>;

export function SignOutButton({
  iconOnly = false,
  variant = "ghost",
  size,
  className,
  wrapperClassName,
}: {
  iconOnly?: boolean;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  className?: string;
  wrapperClassName?: string;
}) {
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
    <div className={cn("flex flex-col items-center gap-1.5", wrapperClassName)}>
      <Button
        type="button"
        variant={variant}
        size={iconOnly ? "icon" : (size ?? "default")}
        className={className}
        disabled={pending}
        aria-label="Sign out"
        title={iconOnly ? "Sign out" : undefined}
        onClick={() => void signOut()}
      >
        <LogOut className="size-4 shrink-0" aria-hidden="true" />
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
