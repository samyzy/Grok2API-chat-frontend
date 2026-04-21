import type { Metadata } from "next";
import { Noto_Sans_SC, Sora } from "next/font/google";
import "@/app/globals.css";

const bodyFont = Noto_Sans_SC({
  subsets: ["latin"],
  variable: "--font-body",
  weight: ["400", "500", "700"]
});

const displayFont = Sora({
  subsets: ["latin"],
  variable: "--font-display",
  weight: ["400", "600", "700"]
});

export const metadata: Metadata = {
  title: "Grok Frontend Console",
  description: "Chat, image, and video frontend for Grok2API."
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>): React.JSX.Element {
  return (
    <html lang="zh-CN">
      <body className={`${bodyFont.variable} ${displayFont.variable}`}>{children}</body>
    </html>
  );
}
