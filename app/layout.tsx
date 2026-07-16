import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ReachForge — Outbound control center",
  description: "Research, personalize, send, and learn from every outbound conversation.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
