import { type ImageContentType, mediaConstants } from "@nearyou/constants";
import { ApiError } from "@/lib/member-api";

const { imageContentTypes, maxImageBytes, maxImageInputPixels } = mediaConstants;
const maxImageSide = 2048;

export const maxImageMiB = Math.round(maxImageBytes / (1024 * 1024));
const maxImageMegapixels = Math.round(maxImageInputPixels / 1_000_000);
export const imageAccept = [...imageContentTypes, ".jpg", ".jpeg", ".png", ".webp"].join(",");

const inspectedPhotos = new WeakMap<File, ImageContentType>();

async function photoContentType(file: File): Promise<ImageContentType | undefined> {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const jpeg = [0xff, 0xd8, 0xff].every((byte, index) => bytes[index] === byte);
  if (jpeg) return "image/jpeg";

  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every(
    (byte, index) => bytes[index] === byte,
  );
  if (png) return "image/png";

  if (
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8)) === "WEBP"
  ) {
    return "image/webp";
  }
}

export async function photoError(file: File) {
  if (file.size > maxImageBytes) return `Choose a photo no larger than ${maxImageMiB} MiB.`;
  const contentType = await photoContentType(file);
  if (!contentType) return "Choose a JPEG, PNG, or WebP photo.";

  const url = URL.createObjectURL(file);
  try {
    const image = new window.Image();
    image.src = url;
    await image.decode();
    if (image.naturalWidth * image.naturalHeight > maxImageInputPixels) {
      return `Choose a photo with a resolution of ${maxImageMegapixels} megapixels or less.`;
    }
    inspectedPhotos.set(file, contentType);
  } catch {
    return "This photo couldn’t be opened. Choose another one.";
  } finally {
    URL.revokeObjectURL(url);
  }
}

function encodeCanvas(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

async function normalizeToJpeg(file: File, signal: AbortSignal): Promise<Blob> {
  const image = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    signal.throwIfAborted();
    const scale = Math.min(1, maxImageSide / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new ApiError(422, "INVALID_IMAGE");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    let blob = await encodeCanvas(canvas, 0.9);
    signal.throwIfAborted();
    if (blob && blob.size > maxImageBytes) {
      blob = await encodeCanvas(canvas, 0.8);
      signal.throwIfAborted();
    }
    if (blob?.type !== "image/jpeg" || blob.size === 0) {
      throw new ApiError(422, "INVALID_IMAGE");
    }
    if (blob.size > maxImageBytes) throw new ApiError(413, "IMAGE_TOO_LARGE");
    return blob;
  } finally {
    image.close();
  }
}

export async function preparePhoto(file: File, normalize: boolean, signal: AbortSignal) {
  if (file.size > maxImageBytes) throw new ApiError(413, "IMAGE_TOO_LARGE");
  const contentType = inspectedPhotos.get(file) ?? (await photoContentType(file));
  if (!contentType) throw new ApiError(415, "UNSUPPORTED_IMAGE");

  if (!normalize) {
    signal.throwIfAborted();
    return { body: file as Blob, contentType };
  }
  const body = await normalizeToJpeg(file, signal);
  return { body, contentType: "image/jpeg" as const };
}
