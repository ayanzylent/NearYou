const defaultApiOrigin = "http://localhost:3001";

export function parseApiOrigin(
  value = process.env.NEXT_PUBLIC_API_URL ?? defaultApiOrigin,
): string {
  const url = URL.parse(value.trim());
  if (!url || !["http:", "https:"].includes(url.protocol) || url.href !== `${url.origin}/`) {
    throw new Error("NEXT_PUBLIC_API_URL must be an HTTP or HTTPS origin.");
  }
  return url.origin;
}

export const apiOrigin = parseApiOrigin();

export function apiUrl(path: string, origin = apiOrigin): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${origin}${normalizedPath}`;
}

export function wsUrl(path: string, origin = apiOrigin): string {
  const url = new URL(apiUrl(path, origin));
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url.toString();
}
