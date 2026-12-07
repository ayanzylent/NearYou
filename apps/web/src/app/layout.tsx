import { appConstants } from "@nearyou/constants";
import type { Metadata } from "next";
import { Inter } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: `${appConstants.name} — ${appConstants.tagline}`,
    template: `%s | ${appConstants.name}`,
  },
  description: appConstants.description,
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${inter.variable} has-[[data-account-layout]]:scrollbar-gutter-both`}
    >
      <body>{children}</body>
    </html>
  );
}
