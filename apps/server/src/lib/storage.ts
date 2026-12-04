import { addAbortSignal, type Readable } from "node:stream";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { Types } from "mongoose";
import type { Constants, MediaKind } from "../plugins/constants.plugin.js";
import type { Env } from "../plugins/env.plugin.js";
import { clock } from "./clock.js";
import { ApiError } from "./http.js";

export function mediaObjectKey(asset: { _id: Types.ObjectId | string; kind: MediaKind }) {
  return `${asset.kind}/${typeof asset._id === "string" ? asset._id : asset._id.toHexString()}`;
}

export interface HeaderObject {
  contentType: string;
  sizeBytes: number;
  etag: string;
  bytes: Buffer;
}

export interface SignedMediaUrl {
  url: string;
  expiresAt: string;
}

export async function signMediaView(
  storage: MediaStore,
  id: Types.ObjectId | string,
  kind: MediaKind,
  now?: Date,
): Promise<{ id: string; url: string; expiresAt: string }> {
  const idString = typeof id === "string" ? id : id.toHexString();
  const signed = await storage
    .presignGet({ key: mediaObjectKey({ _id: idString, kind }), kind, now })
    .catch((error: unknown) => {
      throw new ApiError(503, "MEDIA_UNAVAILABLE", { cause: error });
    });
  return { id: idString, ...signed };
}

export function quantizedGetSigningWindow(now: Date, lifetimeMs: number, bucketMs: number) {
  const bucketStartMs = Math.floor(now.getTime() / bucketMs) * bucketMs;
  return {
    signingDate: new Date(bucketStartMs),
    expiresInSeconds: Math.floor(lifetimeMs / 1000),
    expiresAt: new Date(bucketStartMs + lifetimeMs).toISOString(),
    cacheMaxAgeSeconds: Math.max(0, Math.floor((lifetimeMs - bucketMs) / 1000)),
  };
}

export interface MediaStore {
  presignPut(input: {
    key: string;
    contentType: string;
    sizeBytes: number;
    createdAt: Date;
  }): Promise<{ putUrl: string; headers: Record<string, string> }>;
  presignGet(input: { key: string; kind: MediaKind; now?: Date }): Promise<SignedMediaUrl>;
  readHeader(key: string, maxBytes: number): Promise<HeaderObject | null>;
  delete(key: string): Promise<void>;
}

interface R2Credentials {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
}

function createR2Client({ accountId, accessKeyId, secretAccessKey }: R2Credentials) {
  return new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    requestChecksumCalculation: "WHEN_REQUIRED",
    credentials: { accessKeyId, secretAccessKey },
  });
}

function parseTotalSize(contentRange: string | undefined, contentLength: number | undefined) {
  const match = contentRange?.match(/^bytes \d+-\d+\/(\d+)$/);
  if (match) return Number(match[1]);
  return contentLength;
}

async function readBoundedBytes(body: Readable, maxBytes: number, timeoutMs: number) {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of addAbortSignal(AbortSignal.timeout(timeoutMs), body)) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    const remaining = maxBytes - total;
    if (remaining <= 0) break;
    if (buffer.byteLength >= remaining) {
      chunks.push(buffer.subarray(0, remaining));
      total += remaining;
      body.destroy();
      break;
    }
    chunks.push(buffer);
    total += buffer.byteLength;
  }
  return Buffer.concat(chunks, total);
}

export function createR2Store(
  env: Pick<Env, "R2_ACCOUNT_ID" | "R2_ACCESS_KEY_ID" | "R2_SECRET_ACCESS_KEY" | "R2_BUCKET">,
  {
    maxR2RequestTime,
    mediaUploadPutLifetime,
    mediaGetUrlLifetime,
    mediaGetUrlBucket,
    selfieGetUrlLifetime,
    selfieGetUrlBucket,
  }: Pick<
    Constants["media"],
    | "maxR2RequestTime"
    | "mediaUploadPutLifetime"
    | "mediaGetUrlLifetime"
    | "mediaGetUrlBucket"
    | "selfieGetUrlLifetime"
    | "selfieGetUrlBucket"
  >,
): MediaStore {
  const bucket = env.R2_BUCKET;
  const client = createR2Client({
    accountId: env.R2_ACCOUNT_ID,
    accessKeyId: env.R2_ACCESS_KEY_ID,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY,
  });

  return {
    async presignPut({ key, contentType, sizeBytes, createdAt }) {
      const putUrl = await getSignedUrl(
        client,
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          ContentType: contentType,
          ContentLength: sizeBytes,
          IfNoneMatch: "*",
        }),
        {
          signingDate: createdAt,
          expiresIn: mediaUploadPutLifetime / 1000,
          signableHeaders: new Set(["content-length", "content-type", "if-none-match"]),
        },
      );
      return { putUrl, headers: { "Content-Type": contentType, "If-None-Match": "*" } };
    },
    async presignGet({ key, kind, now = clock.now() }) {
      const lifetimeMs = kind === "selfie" ? selfieGetUrlLifetime : mediaGetUrlLifetime;
      const bucketMs = kind === "selfie" ? selfieGetUrlBucket : mediaGetUrlBucket;
      const { signingDate, expiresInSeconds, expiresAt, cacheMaxAgeSeconds } =
        quantizedGetSigningWindow(now, lifetimeMs, bucketMs);
      const url = await getSignedUrl(
        client,
        new GetObjectCommand({
          Bucket: bucket,
          Key: key,
          ResponseCacheControl: `private, max-age=${cacheMaxAgeSeconds}`,
        }),
        { signingDate, expiresIn: expiresInSeconds },
      );
      return { url, expiresAt };
    },
    async readHeader(key, maxBytes) {
      try {
        const object = await client.send(
          new GetObjectCommand({
            Bucket: bucket,
            Key: key,
            Range: `bytes=0-${maxBytes - 1}`,
          }),
          { abortSignal: AbortSignal.timeout(maxR2RequestTime) },
        );
        if (!object.Body || !("pipe" in object.Body)) throw new Error("Invalid R2 response body.");
        const sizeBytes = parseTotalSize(object.ContentRange, object.ContentLength);
        if (sizeBytes === undefined || !object.ETag || !object.ContentType) {
          object.Body.destroy();
          throw new Error("Invalid R2 object metadata.");
        }
        const bytes = await readBoundedBytes(object.Body, maxBytes, maxR2RequestTime);
        return {
          sizeBytes,
          etag: object.ETag,
          contentType: object.ContentType,
          bytes,
        };
      } catch (error) {
        if (error instanceof S3ServiceException && error.$metadata.httpStatusCode === 404) {
          return null;
        }
        if (error instanceof S3ServiceException && error.$metadata.httpStatusCode === 416) {
          return { sizeBytes: 0, etag: "", contentType: "", bytes: Buffer.alloc(0) };
        }
        throw error;
      }
    },
    async delete(key) {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }), {
        abortSignal: AbortSignal.timeout(maxR2RequestTime),
      });
    },
  };
}
