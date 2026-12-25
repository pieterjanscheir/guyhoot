"use client";
import { ConvexProvider } from "convex/react";
import { useEffect } from "react";
import { useLanguage } from "@/lib/i18n";
import { useKeptFocus } from "./use-kept-focus";
import { useTheme } from "./use-theme";
import { client } from "@/lib/backend/client";

export function Providers({ children }: { children: React.ReactNode }) {
  const language = useLanguage();
  // Screen readers pronounce a page by this.
  useEffect(() => { document.documentElement.lang = language; }, [language]);
  useKeptFocus();
  const theme = useTheme();
  useEffect(() => {
    if (!theme) return;
    document.documentElement.dataset.theme = theme;
    // The bar of the browser follows the device by itself, but not someone's choice.
    const color = getComputedStyle(document.documentElement).getPropertyValue("--color-night");
    document.querySelectorAll<HTMLMetaElement>("meta[name=theme-color]").forEach((meta) => { meta.content = color; });
  }, [theme]);
  return client ? <ConvexProvider client={client}>{children}</ConvexProvider> : children;
}
