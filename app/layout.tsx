import type { Metadata, Viewport } from "next";
import "./globals.css";
import "highlight.js/styles/github.css";

const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME ?? "AI Chat";

export const metadata: Metadata = {
  title: APP_NAME,
  description: "Anthropic Claude を使った汎用 AI アシスタント",
  icons: {
    icon: "/favicon.svg",
    apple: "/favicon.svg",
  },
};

export const viewport: Viewport = {
  themeColor: "#3b82f6",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
