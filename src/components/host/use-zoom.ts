import { useEffect } from "react";

/** The big screen grows with the window, which would undo the zoom of the browser. This puts it back. */
export function useZoom() {
  useEffect(() => {
    const root = document.documentElement;
    const measure = () => {
      const zoom = window.outerWidth / window.innerWidth;
      root.style.setProperty("--zoom", String(zoom > 1.08 ? Math.min(zoom, 3) : 1));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("resize", measure);
      root.style.removeProperty("--zoom");
    };
  }, []);
}
