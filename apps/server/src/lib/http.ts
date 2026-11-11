import type { FastifyReply } from "fastify";
import type { MediaStore } from "./storage.js";

export function ok<T>(data: T) {
  return { success: true, data, statusCode: 200 } as const;
}

export class ApiError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
  ) {
    super(code);
  }
}

export async function sendPrivateImage(
  reply: FastifyReply,
  storage: MediaStore,
  asset: { objectKey: string; contentType: string },
) {
  const stream = await storage.get(asset.objectKey).catch(() => {
    throw new ApiError(503, "MEDIA_UNAVAILABLE");
  });
  return reply
    .code(200)
    .type(asset.contentType)
    .header("cache-control", "private, no-store")
    .send(stream);
}
