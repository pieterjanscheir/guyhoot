import type { MetadataRoute } from "next";
import { NAME } from "@/lib/name";

/** Lets people put the app on their home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: NAME,
    short_name: NAME,
    description: "Live quizzes for a room full of otters.",
    start_url: "/",
    display: "standalone",
    background_color: "#c8eeea",
    theme_color: "#c8eeea",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
