import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Parody Karaoke",
  description: "Sing real songs with made-up lyrics.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
