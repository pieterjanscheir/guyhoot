import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/Providers";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Guyhoot", template: "%s | Guyhoot" },
  description: "Live quizzes for a room full of night owls.",
  openGraph: { siteName: "Guyhoot", type: "website" },
  twitter: { card: "summary_large_image" },
  appleWebApp: { title: "Guyhoot", statusBarStyle: "black-translucent" },
};
export const viewport: Viewport = { themeColor: "#0d2329" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body><Providers>{children}</Providers></body>
    </html>
  );
}
