export function ok<T>(data: T) {
  return { success: true, data, statusCode: 200 } as const;
}

export class ApiError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    options?: ErrorOptions,
  ) {
    super(code, options);
  }
}

export function expectedRevision(header: string | undefined) {
  if (header === undefined) throw new ApiError(428, "REVISION_REQUIRED");
  return Number(header.slice(1, -1));
}
