"use client";

import {
  type AccountStatus,
  type ChatReportStatus,
  chatReportsConstants,
  type Role,
} from "@nearyou/constants";
import { Flag, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { accountStatusBadgeVariant, accountStatusLabels } from "@/components/staff/staff-display";
import { useStaffCounts } from "@/components/staff/staff-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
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
  reporter?: { id: string; name: string };
  targetUser?: { id: string; name: string; status: AccountStatus };
  message?: { text: string; createdAt: string };
};

function reportListPath(status: ReportStatus, cursor?: string | null) {
  const query = new URLSearchParams({ status });
  if (cursor) query.set("cursor", cursor);
  return `admin/chat-reports?${query}`;
}

function ReportQueue({ status, userRole }: { status: ReportStatus; userRole: Role }) {
  const { setOpenReports } = useStaffCounts();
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
      setOpenReports((current) => Math.max(0, current - 1));
      setNotice("Report resolved.");
    } catch (problem) {
      setActionError(requestError(problem, "Couldn’t resolve the report."));
    } finally {
      setResolving(undefined);
    }
  }

  return (
    <div className="grid gap-4">
      {!page && !error && (
        <div role="status" aria-label="Loading reports" className="grid gap-4">
          {["skeleton-a", "skeleton-b"].map((key) => (
            <Card key={key}>
              <CardHeader className="gap-3">
                <Skeleton className="h-5 w-36" />
                <Skeleton className="h-4 w-full max-w-md" />
              </CardHeader>
              <CardContent className="grid gap-2">
                <Skeleton className="h-4 w-56" />
                <Skeleton className="h-4 w-48" />
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      {error && (
        <Card>
          <CardContent className="grid justify-items-start gap-3 py-6">
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setError("");
                setAttempt((previous) => previous + 1);
              }}
            >
              Try again
            </Button>
          </CardContent>
        </Card>
      )}
      {notice && (
        <p role="status" className="text-sm text-muted-foreground">
          {notice}
        </p>
      )}
      {actionError && (
        <p role="alert" className="text-sm text-destructive">
          {actionError}
        </p>
      )}
      {page && !page.items.length && (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
            <div className="grid size-10 place-items-center rounded-full bg-muted text-muted-foreground">
              <Flag className="size-5" aria-hidden="true" />
            </div>
            <p className="font-medium">No {status} reports</p>
            <p className="text-sm text-muted-foreground">
              {status === "open"
                ? "All submitted chat and profile reports have been handled."
                : "Resolved reports will appear here."}
            </p>
          </CardContent>
        </Card>
      )}
      <ul className="grid gap-4">
        {page?.items.map((report) => (
          <li key={report.id}>
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={report.messageId ? "destructive" : "secondary"}>
                    {report.messageId ? "Message report" : "Profile report"}
                  </Badge>
                  <Badge variant="outline">{status === "open" ? "Open" : "Resolved"}</Badge>
                </div>
                <time
                  dateTime={report.createdAt}
                  className="text-xs text-muted-foreground tabular-nums"
                >
                  {chatDate(report.createdAt)} at {chatTime(report.createdAt)}
                </time>
              </CardHeader>

              <CardContent className="grid gap-4">
                <p className="text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere">
                  {report.reason}
                </p>

                {report.message && (
                  <blockquote className="rounded-xl border border-l-2 border-l-primary bg-muted/40 px-3.5 py-2.5 text-sm whitespace-pre-wrap wrap-anywhere text-muted-foreground">
                    {report.message.text}
                  </blockquote>
                )}

                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                  <div className="min-w-0">
                    <dt className="text-xs font-medium text-muted-foreground">Reporter</dt>
                    <dd className="mt-0.5 flex flex-wrap items-center gap-x-2">
                      {report.reporter?.name && (
                        <span className="font-medium">{report.reporter.name}</span>
                      )}
                      <span className="font-mono text-xs text-muted-foreground wrap-anywhere">
                        {report.reporterId}
                      </span>
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs font-medium text-muted-foreground">Reported member</dt>
                    <dd className="mt-0.5 flex flex-wrap items-center gap-2">
                      {report.targetUser?.name && (
                        <span className="font-medium">{report.targetUser.name}</span>
                      )}
                      {report.targetUser?.status && (
                        <Badge variant={accountStatusBadgeVariant(report.targetUser.status)}>
                          {accountStatusLabels[report.targetUser.status]}
                        </Badge>
                      )}
                      <span className="font-mono text-xs text-muted-foreground wrap-anywhere">
                        {report.targetUserId}
                      </span>
                    </dd>
                  </div>
                  {report.conversationId && (
                    <div className="min-w-0">
                      <dt className="text-xs font-medium text-muted-foreground">Conversation</dt>
                      <dd className="mt-0.5 font-mono text-xs text-muted-foreground wrap-anywhere">
                        {report.conversationId}
                      </dd>
                    </div>
                  )}
                  {report.resolvedAt && (
                    <div className="min-w-0">
                      <dt className="text-xs font-medium text-muted-foreground">Resolved</dt>
                      <dd className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                        {chatDate(report.resolvedAt)} at {chatTime(report.resolvedAt)}
                      </dd>
                    </div>
                  )}
                </dl>
              </CardContent>

              {(status === "open" || userRole === "admin") && (
                <CardFooter className="flex flex-wrap gap-2">
                  {status === "open" && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={Boolean(resolving)}
                      onClick={() => void resolve(report.id)}
                    >
                      {resolving === report.id ? "Resolving…" : "Resolve report"}
                    </Button>
                  )}
                  {userRole === "admin" && (
                    <Button asChild variant="secondary">
                      <Link
                        href={`/staff/users?${new URLSearchParams({ q: report.targetUserId })}`}
                        prefetch={false}
                      >
                        <ShieldAlert aria-hidden="true" />
                        Moderate member
                      </Link>
                    </Button>
                  )}
                </CardFooter>
              )}
            </Card>
          </li>
        ))}
      </ul>
      {page?.nextCursor && (
        <div>
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => void loadMore()}
          >
            Load more
          </Button>
        </div>
      )}
    </div>
  );
}

const reportStatusLabels = {
  open: "Open",
  resolved: "Resolved",
} as const satisfies Record<ReportStatus, string>;

export function ChatReportsView({ userRole }: { userRole: Role }) {
  const [status, setStatus] = useState<ReportStatus>("open");
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[1.75rem]/tight font-semibold tracking-tight sm:text-[2rem]">
            Chat reports
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Review member safety reports and resolve flagged conversations.
          </p>
        </div>
        <fieldset className="inline-flex rounded-4xl border bg-muted/40 p-1">
          <legend className="sr-only">Report status</legend>
          {chatReportsConstants.statuses.map((entry) => (
            <Button
              key={entry}
              type="button"
              size="sm"
              variant={status === entry ? "default" : "ghost"}
              aria-pressed={status === entry}
              onClick={() => setStatus(entry)}
            >
              {reportStatusLabels[entry]}
            </Button>
          ))}
        </fieldset>
      </div>
      <ReportQueue key={status} status={status} userRole={userRole} />
    </div>
  );
}
