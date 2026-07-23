import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "ReachForge — Turn the right leads into real conversations",
    template: "%s · ReachForge",
  },
  description: "Research, verify, personalize, send, and learn from one controlled outbound workspace.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
