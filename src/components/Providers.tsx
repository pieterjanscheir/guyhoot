"use client";
import { ConvexProvider } from "convex/react";
import { useEffect } from "react";
import { useLanguage } from "@/lib/i18n";
import { useTheme } from "./use-theme";
import { client } from "@/lib/backend/client";

export function Providers({ children }: { children: React.ReactNode }) {
  const language = useLanguage();
  // Screen readers pronounce a page by this.
  useEffect(() => { document.documentElement.lang = language; }, [language]);
  const theme = useTheme();
  useEffect(() => { if (theme) document.documentElement.dataset.theme = theme; }, [theme]);
  return client ? <ConvexProvider client={client}>{children}</ConvexProvider> : children;
}
