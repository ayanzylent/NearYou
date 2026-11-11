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
    default: "Dating — Meet someone nearby",
    template: "%s | Dating",
  },
  description: "A thoughtful introduction. A real connection. Meet someone nearby.",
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
