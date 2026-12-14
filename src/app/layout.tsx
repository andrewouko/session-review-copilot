import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Session Review Copilot",
  description:
    "AI-powered review of group sessions, checked by a human supervisor.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50">{children}</body>
    </html>
  );
}
