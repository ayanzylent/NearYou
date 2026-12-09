import type { NextConfig } from "next";

function validatePublicApiUrl() {
  const raw = process.env.NEXT_PUBLIC_API_URL;
  if (!raw) {
    if (process.env.VERCEL) {
      throw new Error("NEXT_PUBLIC_API_URL is required for Vercel builds.");
    }
    return;
  }
  const url = URL.parse(raw.trim());
  if (!url || !["http:", "https:"].includes(url.protocol) || url.href !== `${url.origin}/`) {
    throw new Error("NEXT_PUBLIC_API_URL must be an HTTP or HTTPS origin.");
  }
}

validatePublicApiUrl();

const nextConfig: NextConfig = {
  devIndicators: false,
};

export default nextConfig;
