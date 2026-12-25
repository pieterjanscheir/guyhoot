import type { Metadata, Viewport } from "next";
import { NAME } from "@/lib/name";
import { Providers } from "@/components/Providers";
import { themeScript } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: NAME, template: `%s | ${NAME}` },
  description: "Live quizzes for a room full of otters.",
  openGraph: { siteName: NAME, type: "website" },
  twitter: { card: "summary_large_image" },
  appleWebApp: { title: NAME, statusBarStyle: "default" },
};
export const viewport: Viewport = { themeColor: [
  { media: "(prefers-color-scheme: light)", color: "#c8eeea" },
  { media: "(prefers-color-scheme: dark)", color: "#1d4a50" },
] };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body><Providers>{children}</Providers></body>
    </html>
  );
}
