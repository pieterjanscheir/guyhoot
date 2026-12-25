export type Theme = "light" | "dark";
export const KEY = "guyhoot:theme";
export const DARK = "(prefers-color-scheme: dark)";

/** What someone chose, else what their device likes. */
export const pickTheme = (chosen: string | null, deviceIsDark: boolean): Theme =>
  chosen === "light" || chosen === "dark" ? chosen : deviceIsDark ? "dark" : "light";

/** Runs in the page before anything is drawn, so the wrong colours never flash by. */
export const themeScript = `try{document.documentElement.dataset.theme=(${pickTheme})(localStorage.getItem("${KEY}"),matchMedia("${DARK}").matches)}catch{}`;
