export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
  ) {
    super(code);
  }
}

type ApiResult<T> = { success: true; data: T } | { success: false; error: string };

export async function memberApi<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`/api/v1/${path}`, { ...options, cache: "no-store" });
  const result: ApiResult<T> | undefined = await response.json().catch(() => undefined);
  if (!response.ok || !result?.success) {
    throw new ApiError(response.status, result?.success === false ? result.error : "UNAVAILABLE");
  }
  return result.data;
}

export function jsonMutation(method: "POST" | "PATCH" | "PUT", body: object): RequestInit {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}
