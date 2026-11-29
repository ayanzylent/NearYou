import type { Constants, ImageContentType } from "../plugins/constants.plugin.js";
import { ApiError } from "./http.js";

const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function detectContentType(bytes: Buffer): ImageContentType | undefined {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (bytes.length >= pngSignature.length && bytes.subarray(0, 8).equals(pngSignature)) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }
}

function isStartOfFrame(marker: number) {
  return marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
}

function inspectJpeg(bytes: Buffer) {
  let offset = 2;
  while (offset < bytes.length) {
    if (bytes.readUInt8(offset) !== 0xff) throw new ApiError(422, "INVALID_IMAGE");
    while (offset < bytes.length && bytes.readUInt8(offset) === 0xff) offset += 1;
    if (offset >= bytes.length) throw new ApiError(422, "INVALID_IMAGE");

    const marker = bytes.readUInt8(offset++);
    if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd8)) continue;
    if (marker === 0xd9 || marker === 0xda) throw new ApiError(422, "INVALID_IMAGE");
    if (offset + 2 > bytes.length) throw new ApiError(422, "INVALID_IMAGE");

    const length = bytes.readUInt16BE(offset);
    if (length < 2) throw new ApiError(422, "INVALID_IMAGE");

    if (isStartOfFrame(marker)) {
      if (length < 8 || offset + 7 > bytes.length) throw new ApiError(422, "INVALID_IMAGE");
      return {
        height: bytes.readUInt16BE(offset + 3),
        width: bytes.readUInt16BE(offset + 5),
      };
    }
    offset += length;
  }
  throw new ApiError(422, "INVALID_IMAGE");
}

function inspectPng(bytes: Buffer) {
  if (
    bytes.length < 33 ||
    bytes.readUInt32BE(8) !== 13 ||
    bytes.toString("ascii", 12, 16) !== "IHDR"
  ) {
    throw new ApiError(422, "INVALID_IMAGE");
  }
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);

  let offset = 8;
  while (offset + 8 <= bytes.length) {
    const chunkLength = bytes.readUInt32BE(offset);
    const chunkType = bytes.toString("ascii", offset + 4, offset + 8);
    if (chunkType === "acTL") throw new ApiError(415, "UNSUPPORTED_IMAGE");
    if (chunkType === "IDAT" || chunkType === "IEND") break;
    const next = offset + 12 + chunkLength;
    if (next <= offset || next > bytes.length) break;
    offset = next;
  }
  return { width, height };
}

function inspectWebp(bytes: Buffer) {
  if (bytes.length < 20) throw new ApiError(422, "INVALID_IMAGE");
  const chunk = bytes.toString("ascii", 12, 16);
  if (chunk === "VP8 ") {
    if (
      bytes.length < 30 ||
      (bytes.readUInt8(20) & 1) !== 0 ||
      bytes.readUInt8(23) !== 0x9d ||
      bytes.readUInt8(24) !== 0x01 ||
      bytes.readUInt8(25) !== 0x2a
    ) {
      throw new ApiError(422, "INVALID_IMAGE");
    }
    return {
      width: bytes.readUInt16LE(26) & 0x3fff,
      height: bytes.readUInt16LE(28) & 0x3fff,
    };
  }
  if (chunk === "VP8L") {
    if (bytes.length < 25 || bytes.readUInt8(20) !== 0x2f) {
      throw new ApiError(422, "INVALID_IMAGE");
    }
    const packed = bytes.readUInt32LE(21);
    return {
      width: (packed & 0x3fff) + 1,
      height: ((packed >> 14) & 0x3fff) + 1,
    };
  }
  if (chunk === "VP8X") {
    if (bytes.length < 30) throw new ApiError(422, "INVALID_IMAGE");
    if ((bytes.readUInt8(20) & 0x02) !== 0) throw new ApiError(415, "UNSUPPORTED_IMAGE");
    return {
      width: (bytes.readUInt8(24) | (bytes.readUInt8(25) << 8) | (bytes.readUInt8(26) << 16)) + 1,
      height: (bytes.readUInt8(27) | (bytes.readUInt8(28) << 8) | (bytes.readUInt8(29) << 16)) + 1,
    };
  }
  throw new ApiError(422, "INVALID_IMAGE");
}

const parsers: Record<ImageContentType, (bytes: Buffer) => { width: number; height: number }> = {
  "image/jpeg": inspectJpeg,
  "image/png": inspectPng,
  "image/webp": inspectWebp,
};

/** Validates magic bytes, header dimensions, and single-frame status from an image prefix buffer. */
export function inspectImageHeader(
  bytes: Buffer,
  contentType: ImageContentType,
  media: Pick<Constants["media"], "maxImageInputPixels">,
) {
  const detectedContentType = detectContentType(bytes);
  if (!detectedContentType || detectedContentType !== contentType) {
    throw new ApiError(422, "INVALID_IMAGE");
  }
  const { width, height } = parsers[detectedContentType](bytes);
  if (width <= 0 || height <= 0 || width * height > media.maxImageInputPixels) {
    throw new ApiError(422, "INVALID_IMAGE");
  }
  return { width, height };
}
