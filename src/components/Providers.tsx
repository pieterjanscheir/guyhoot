"use client";
import { ConvexProvider } from "convex/react";
import { client } from "@/lib/backend/client";

export function Providers({ children }: { children: React.ReactNode }) {
  return client ? <ConvexProvider client={client}>{children}</ConvexProvider> : children;
}
