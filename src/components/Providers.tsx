"use client";
import { ConvexProvider } from "convex/react";
import { useEffect } from "react";
import { useLanguage } from "@/lib/i18n";
import { client } from "@/lib/backend/client";

export function Providers({ children }: { children: React.ReactNode }) {
  const language = useLanguage();
  // Screen readers pronounce a page by this.
  useEffect(() => { document.documentElement.lang = language; }, [language]);
  return client ? <ConvexProvider client={client}>{children}</ConvexProvider> : children;
}
