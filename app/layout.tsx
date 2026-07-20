import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "铸律棋 · Castlaw",
  description: "双人、零和、轮流行动的规则创造棋。",
};

export default function RootLayout({ children }: Readonly<{children: React.ReactNode}>) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}
