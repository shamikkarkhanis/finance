import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Finance Node Editor",
  description: "Visually map your financial flow with an interactive node graph",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-canvas text-foreground antialiased">
        {children}
      </body>
    </html>
  );
}
