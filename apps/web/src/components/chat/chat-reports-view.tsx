"use client";

import { type ChatReportStatus, chatReportsConstants } from "@dating/constants";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ApiError, memberApi } from "@/lib/member-api";
import { chatDate, chatTime, type Page, requestError } from "./chat-api";

type ReportStatus = ChatReportStatus;
type Report = {
  id: string;
  reporterId: string;
  targetUserId: string;
  conversationId?: string;
  messageId?: string;
  reason: string;
  createdAt: string;
  resolvedAt?: string;
  resolvedById?: string;
  message?: { text: string; createdAt: string };
};

function reportListPath(status: ReportStatus, cursor?: string | null) {
  const query = new URLSearchParams({ status });
  if (cursor) query.set("cursor", cursor);
  return `admin/chat-reports?${query}`;
}

function ReportQueue({ status }: { status: ReportStatus }) {
  const [page, setPage] = useState<Page<Report>>();
  const [pending, setPending] = useState(false);
  const [resolving, setResolving] = useState<string>();
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: The counter explicitly retries the request.
  useEffect(() => {
    const controller = new AbortController();
    void memberApi<Page<Report>>(reportListPath(status), { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setPage(data);
      })
      .catch((problem: unknown) => {
        if (controller.signal.aborted) return;
        if (problem instanceof ApiError && [401, 403].includes(problem.status)) {
          setError("Sign in with an authorized staff account to view reports.");
        } else {
          setError("Couldn’t load reports.");
        }
      });
    return () => controller.abort();
  }, [attempt, status]);

  async function loadMore() {
    if (!page?.nextCursor || pending) return;
    setPending(true);
    setActionError("");
    try {
      const next = await memberApi<Page<Report>>(reportListPath(status, page.nextCursor));
      setPage((current) => ({
        items: [...(current?.items ?? []), ...next.items],
        nextCursor: next.nextCursor,
      }));
    } catch (problem) {
      setActionError(requestError(problem, "Couldn’t load more reports."));
    } finally {
      setPending(false);
    }
  }

  async function resolve(id: string) {
    setResolving(id);
    setActionError("");
    setNotice("");
    try {
      await memberApi(`admin/chat-reports/${encodeURIComponent(id)}`, { method: "PATCH" });
      setPage(
        (current) =>
          current && { ...current, items: current.items.filter((item) => item.id !== id) },
      );
      setNotice("Report resolved.");
    } catch (problem) {
      setActionError(requestError(problem, "Couldn’t resolve the report."));
    } finally {
      setResolving(undefined);
    }
  }

  return (
    <>
      {!page && !error && (
        <p role="status" className="text-muted-foreground">
          Loading reports…
        </p>
      )}
      {error && (
        <div className="grid justify-items-start gap-2">
          <p role="alert">{error}</p>
          <Button
            variant="outline"
            onClick={() => {
              setError("");
              setAttempt((previous) => previous + 1);
            }}
          >
            Try again
          </Button>
        </div>
      )}
      {notice && (
        <p role="status" className="mb-3 text-sm text-muted-foreground">
          {notice}
        </p>
      )}
      {actionError && (
        <p role="alert" className="mb-3 text-sm text-destructive">
          {actionError}
        </p>
      )}
      {page && !page.items.length && <p className="text-muted-foreground">No {status} reports.</p>}
      <ul className="grid gap-4">
        {page?.items.map((report) => (
          <li key={report.id} className="rounded-2xl border p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">
                {report.messageId ? "Message report" : "Profile report"}
              </h2>
              <time dateTime={report.createdAt} className="text-sm text-muted-foreground">
                {chatDate(report.createdAt)} at {chatTime(report.createdAt)}
              </time>
            </div>
            <p className="mb-3 whitespace-pre-wrap wrap-anywhere">{report.reason}</p>
            {report.message && (
              <blockquote className="mb-3 border-s-2 px-3 py-1 text-sm whitespace-pre-wrap wrap-anywhere text-muted-foreground">
                {report.message.text}
              </blockquote>
            )}
            <dl className="grid gap-1 text-sm text-muted-foreground">
              <div className="flex flex-wrap gap-x-2">
                <dt>Reporter</dt>
                <dd className="font-mono wrap-anywhere">{report.reporterId}</dd>
              </div>
              <div className="flex flex-wrap gap-x-2">
                <dt>Reported member</dt>
                <dd className="font-mono wrap-anywhere">{report.targetUserId}</dd>
              </div>
              {report.conversationId && (
                <div className="flex flex-wrap gap-x-2">
                  <dt>Conversation</dt>
                  <dd className="font-mono wrap-anywhere">{report.conversationId}</dd>
                </div>
              )}
              {report.resolvedAt && (
                <div className="flex flex-wrap gap-x-2">
                  <dt>Resolved</dt>
                  <dd>
                    {chatDate(report.resolvedAt)} at {chatTime(report.resolvedAt)}
                  </dd>
                </div>
              )}
            </dl>
            {status === "open" && (
              <Button
                className="mt-4"
                variant="outline"
                disabled={Boolean(resolving)}
                onClick={() => void resolve(report.id)}
              >
                {resolving === report.id ? "Resolving…" : "Resolve report"}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {page?.nextCursor && (
        <Button
          className="mt-5"
          variant="outline"
          disabled={pending}
          onClick={() => void loadMore()}
        >
          Load more
        </Button>
      )}
    </>
  );
}

const reportStatusLabels = {
  open: "Open",
  resolved: "Resolved",
} as const satisfies Record<ReportStatus, string>;

export function ChatReportsView() {
  const [status, setStatus] = useState<ReportStatus>("open");
  return (
    <main>
      <h1 className="mb-6 text-[2rem]/tight font-semibold tracking-tight">Chat reports</h1>
      <fieldset className="mb-5 flex gap-2">
        <legend className="sr-only">Report status</legend>
        {chatReportsConstants.statuses.map((entry) => (
          <Button
            key={entry}
            variant={status === entry ? "default" : "outline"}
            aria-pressed={status === entry}
            onClick={() => setStatus(entry)}
          >
            {reportStatusLabels[entry]}
          </Button>
        ))}
      </fieldset>
      <ReportQueue key={status} status={status} />
    </main>
  );
}
