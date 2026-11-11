"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Connection = "checking" | "online" | "offline";

const apiUrl = (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:3001").replace(/\/+$/, "");

const presentation = {
  checking: {
    label: "Checking connection",
    title: "Making contact…",
    dot: "bg-[#a2956f]",
    badge: "bg-[#f1eee5] text-[#7e7048]",
  },
  online: {
    label: "API connected",
    title: "Everything is connected.",
    dot: "bg-[#5f8056]",
    badge: "bg-[#edf3e9] text-[#526c48]",
  },
  offline: {
    label: "API unavailable",
    title: "Waiting for your API.",
    dot: "bg-[#ad764f]",
    badge: "bg-[#f7eee5] text-[#92613e]",
  },
} satisfies Record<Connection, { label: string; title: string; dot: string; badge: string }>;

export function ConnectionStatus() {
  const [connection, setConnection] = useState<Connection>("checking");
  const [message, setMessage] = useState("Checking that your server is ready.");
  const [lastChecked, setLastChecked] = useState<Date | null>(null);
  const activeRequest = useRef<AbortController | null>(null);

  const checkConnection = useCallback(async () => {
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 8000);

    setConnection("checking");
    setMessage("Checking that your server is ready.");

    try {
      const response = await fetch(`${apiUrl}/health`, {
        signal: controller.signal,
        cache: "no-store",
        headers: { Accept: "application/json" },
      });

      if (!response.ok) {
        throw new Error(`The API responded with HTTP ${response.status}.`);
      }

      const data: unknown = await response.json().catch(() => {
        throw new Error("The API returned an invalid JSON response.");
      });
      if (
        typeof data !== "object" ||
        data === null ||
        !("status" in data) ||
        data.status !== "ok"
      ) {
        throw new Error("The API returned an unexpected health response.");
      }

      if (activeRequest.current !== controller) return;
      setConnection("online");
      setMessage("Your web app can reach the Fastify server. Ready for the next step.");
      setLastChecked(new Date());
    } catch (error) {
      if (activeRequest.current !== controller) return;
      if (controller.signal.aborted && !timedOut) return;

      setConnection("offline");
      setMessage(
        timedOut
          ? "The API took too long to respond. Check the server and try again."
          : error instanceof Error && error.message.startsWith("The API")
            ? error.message
            : "Couldn’t reach the API. Check that the server is running, then try again.",
      );
      setLastChecked(new Date());
    } finally {
      clearTimeout(timeout);
    }
  }, []);

  useEffect(() => {
    void checkConnection();
    return () => {
      activeRequest.current?.abort();
      activeRequest.current = null;
    };
  }, [checkConnection]);

  const current = presentation[connection];

  return (
    <section
      aria-labelledby="connection-title"
      className="rounded-3xl border border-black/10 bg-white/85 p-7 shadow-[0_20px_70px_-40px_#5c5747] sm:p-9"
    >
      <div className="mb-10 flex items-center justify-between gap-3">
        <span className="text-xs font-semibold tracking-[0.14em] text-[#7a7f75]">CONNECTION</span>
        <span
          className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-medium ${current.badge}`}
        >
          <span className={`size-1.5 rounded-full ${current.dot}`} aria-hidden="true" />
          {current.label}
        </span>
      </div>

      <div role="status" aria-live="polite" aria-atomic="true">
        <h2
          id="connection-title"
          className="text-2xl leading-tight font-medium tracking-[-0.035em] sm:text-3xl"
        >
          {current.title}
        </h2>
        <p className="mt-3 min-h-14 text-sm leading-6 text-[#6a7067]">{message}</p>
      </div>

      <dl className="mt-7 space-y-4 border-y border-black/8 py-5 text-xs">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
          <dt className="text-[#777d73]">API endpoint</dt>
          <dd className="break-all font-mono text-[#4d5549]">{apiUrl}/health</dd>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <dt className="text-[#777d73]">Last checked</dt>
          <dd className="text-[#4d5549]">
            {lastChecked ? (
              <time dateTime={lastChecked.toISOString()}>
                {lastChecked.toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                })}
              </time>
            ) : (
              "Not checked yet"
            )}
          </dd>
        </div>
      </dl>

      <button
        type="button"
        onClick={() => void checkConnection()}
        disabled={connection === "checking"}
        className="mt-7 flex w-full items-center justify-center gap-3 rounded-xl bg-[#354731] px-5 py-3.5 text-sm font-medium text-white transition-colors hover:bg-[#263623] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#54694c] disabled:cursor-wait disabled:opacity-60"
      >
        {connection === "checking" ? "Checking…" : "Check connection"}
        <span aria-hidden="true">↗</span>
      </button>
    </section>
  );
}
