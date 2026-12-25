import type { Metadata, Viewport } from "next";
import { NAME } from "@/lib/name";
import { Providers } from "@/components/Providers";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: NAME, template: `%s | ${NAME}` },
  description: "Live quizzes for a room full of night owls.",
  openGraph: { siteName: NAME, type: "website" },
  twitter: { card: "summary_large_image" },
  appleWebApp: { title: NAME, statusBarStyle: "black-translucent" },
};
export const viewport: Viewport = { themeColor: "#0d2329" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body><Providers>{children}</Providers></body>
    </html>
  );
}
