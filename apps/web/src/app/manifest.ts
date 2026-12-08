import { appConstants } from "@nearyou/constants";
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${appConstants.name} — ${appConstants.tagline}`,
    short_name: appConstants.name,
    description: appConstants.description,
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#c6005c",
    icons: [
      { src: "/favicon.ico", sizes: "any", type: "image/x-icon" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
