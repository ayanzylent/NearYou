import type { AccountStatus } from "@dating/constants";

export const accountStatusLabels = {
  active: "Active",
  pending: "Pending review",
  changes_requested: "Changes requested",
  approved: "Approved",
  paused: "Paused",
  deactivated: "Deactivated",
  under_review: "Under review",
  suspended: "Suspended",
  banned: "Banned",
} as const satisfies Record<AccountStatus, string>;

export function accountStatusBadgeVariant(
  status: AccountStatus,
): "default" | "secondary" | "destructive" | "outline" {
  switch (status) {
    case "approved":
      return "default";
    case "under_review":
      return "secondary";
    case "suspended":
    case "banned":
      return "destructive";
    default:
      return "outline";
  }
}

export function initialsFor(name?: string, fallback = "?") {
  const source = name?.trim();
  if (!source) return fallback.slice(0, 2).toUpperCase();
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}
