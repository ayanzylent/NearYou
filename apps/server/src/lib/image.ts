import sharp from "sharp";
import { maxImageBytes } from "../constants/domain.js";
import { ApiError } from "./http.js";

const allowedFormats = new Set(["jpeg", "png", "webp"]);
const limitInputPixels = 25_000_000;
export const normalizedContentType = "image/jpeg";

export async function normalizeImage(bytes: Buffer) {
  if (bytes.byteLength > maxImageBytes) throw new ApiError(413, "IMAGE_TOO_LARGE");
  try {
    const image = sharp(bytes, { limitInputPixels });
    const metadata = await image.metadata();
    if (!metadata.format || !allowedFormats.has(metadata.format) || (metadata.pages ?? 1) > 1) {
      throw new ApiError(415, "UNSUPPORTED_IMAGE");
    }
    return await image
      .autoOrient()
      .resize(2048, 2048, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 85 })
      .toBuffer();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(422, "INVALID_IMAGE");
  }
}
