import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["{src,convex,scripts}/**/*.test.ts"],
    coverage: {
      // The rules and both backends. Screens and React hooks are covered by e2e/.
      include: ["src/lib/**/*.ts", "convex/*.ts"],
      exclude: ["convex/_generated/**", "src/lib/backend/{client,index,remote}.ts", "src/lib/{bots,copy,download,owl-picture,sound,wake-lock}.ts"],
      reporter: ["text", "html"],
      thresholds: { statements: 90, branches: 85, functions: 85, lines: 90 },
    },
  },
});
