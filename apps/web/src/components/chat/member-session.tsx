"use client";

import { useRouter } from "next/navigation";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { accountHomePath } from "@/lib/account-routes";
import { authClient } from "@/lib/auth-client";
import { ApiError, memberApi } from "@/lib/member-api";
import { membershipChanged } from "./chat-api";

type MemberSession = { revision: number; refresh: () => void };
const MemberContext = createContext<MemberSession | null>(null);
const pollInterval = 5_000;

export function MemberSessionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [status, setStatus] = useState<"checking" | "ready" | "error">("checking");
  const [accessCheck, setAccessCheck] = useState(0);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((previous) => previous + 1), []);

  useEffect(() => {
    function recheck() {
      setStatus("checking");
      setAccessCheck((previous) => previous + 1);
    }
    window.addEventListener(membershipChanged, recheck);
    return () => window.removeEventListener(membershipChanged, recheck);
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: The counter explicitly retries the request.
  useEffect(() => {
    const controller = new AbortController();
    void memberApi<{ userId: string }>("chat/access", { signal: controller.signal })
      .then(() => {
        if (!controller.signal.aborted) setStatus("ready");
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) router.replace("/");
        else if (error instanceof ApiError && error.status === 403) {
          void authClient
            .getSession()
            .then(({ data }) => {
              if (!data?.user) {
                router.replace("/");
                return;
              }
              const target = accountHomePath(data.user.role, data.user.status);
              router.replace(target === "/discover" ? "/suspended" : target);
            })
            .catch(() => router.replace("/"));
        } else setStatus("error");
      });
    return () => controller.abort();
  }, [accessCheck, router]);

  useEffect(() => {
    if (status !== "ready") return;
    let socket: WebSocket | undefined;
    let reconnect: number | undefined;
    let refreshTimer: number | undefined;
    let stopped = false;
    const address = new URL("/api/v1/chat/events", window.location.href);
    address.protocol = window.location.protocol === "https:" ? "wss:" : "ws:";

    function refreshVisible() {
      if (document.visibilityState !== "visible") return;
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(refresh, 80);
    }

    function connect() {
      socket = new WebSocket(address);
      socket.addEventListener("open", () => {
        refreshVisible();
      });
      socket.addEventListener("message", ({ data }) => {
        if (data === "chat.updated") refreshVisible();
      });
      socket.addEventListener("close", () => {
        if (stopped) return;
        refreshVisible();
        reconnect = window.setTimeout(connect, pollInterval);
      });
      socket.addEventListener("error", () => socket?.close());
    }

    connect();
    const polling = window.setInterval(() => {
      if (socket?.readyState !== WebSocket.OPEN) refreshVisible();
    }, pollInterval);
    document.addEventListener("visibilitychange", refreshVisible);
    window.addEventListener("online", refreshVisible);

    return () => {
      stopped = true;
      socket?.close();
      window.clearInterval(polling);
      window.clearTimeout(reconnect);
      window.clearTimeout(refreshTimer);
      document.removeEventListener("visibilitychange", refreshVisible);
      window.removeEventListener("online", refreshVisible);
    };
  }, [refresh, status]);

  if (status === "checking") {
    return <p className="grid min-h-dvh place-items-center text-muted-foreground">Loading…</p>;
  }
  if (status === "error") {
    return (
      <main className="grid min-h-dvh place-content-center justify-items-center gap-4 p-6 text-center">
        <p role="alert">Couldn’t load your account.</p>
        <Button
          onClick={() => {
            setStatus("checking");
            setAccessCheck((previous) => previous + 1);
          }}
        >
          Try again
        </Button>
      </main>
    );
  }
  return <MemberContext.Provider value={{ revision, refresh }}>{children}</MemberContext.Provider>;
}

export function useMemberSession() {
  const session = useContext(MemberContext);
  if (!session) throw new Error("Member screens require a member session");
  return session;
}
