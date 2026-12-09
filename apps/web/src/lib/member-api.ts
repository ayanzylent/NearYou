import { appConstants } from "@nearyou/constants";
import { apiUrl } from "./api-origin.ts";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

type ApiResult<T> = { success: true; data: T } | { success: false; error: string };

export async function memberApi<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(apiUrl(`/api/v1/${path}`), {
    ...options,
    credentials: "include",
    cache: "no-store",
  });
  const result: ApiResult<T> | undefined = await response.json().catch(() => undefined);
  if (!response.ok || !result?.success) {
    throw new ApiError(response.status, result?.success === false ? result.error : "UNAVAILABLE");
  }
  return result.data;
}

export const membershipChanged = `${appConstants.slug}:membership-changed`;

export function approvedMemberApi<T>(path: string, options?: RequestInit): Promise<T> {
  return memberApi<T>(path, options).catch((error: unknown) => {
    if (
      error instanceof ApiError &&
      (error.status === 401 ||
        ["ACCOUNT_RESTRICTED", "PROFILE_APPROVAL_REQUIRED"].includes(error.code))
    ) {
      window.dispatchEvent(new Event(membershipChanged));
    }
    throw error;
  });
}

export function revisionRequest(revision: number, options: RequestInit): RequestInit {
  const headers = new Headers(options.headers);
  headers.set("If-Match", `"${revision}"`);
  return { ...options, headers };
}

export function jsonMutation(method: "POST" | "PATCH" | "PUT", body: object): RequestInit {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}
