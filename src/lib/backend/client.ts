"use client";
import { ConvexReactClient } from "convex/react";

const url = process.env.NEXT_PUBLIC_CONVEX_URL;
export const client = url ? new ConvexReactClient(url) : null;
