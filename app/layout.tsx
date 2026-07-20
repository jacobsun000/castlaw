import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "暗律五子",
  description: "在棋盘上布下棋子，也布下一条秘密的律。",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
