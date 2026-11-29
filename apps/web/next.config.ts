import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  async rewrites() {
    const api = new URL(process.env.API_INTERNAL_URL ?? "http://127.0.0.1:3001");
    if (!["http:", "https:"].includes(api.protocol) || api.href !== `${api.origin}/`) {
      throw new Error("API_INTERNAL_URL must be an HTTP or HTTPS origin.");
    }
    return [
      { source: "/api/auth/:path*", destination: `${api.origin}/api/auth/:path*` },
      { source: "/api/v1/:path*", destination: `${api.origin}/api/v1/:path*` },
      { source: "/health/ready", destination: `${api.origin}/health/ready` },
    ];
  },
};

export default nextConfig;
