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
  title: "Grok2API 多模态工作台",
  description: "一个用于对话、图像和视频能力调试的统一入口。"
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
