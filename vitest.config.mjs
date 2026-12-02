import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    include: ["ui/**/*.test.{ts,tsx}"],
    setupFiles: ["ui/test/setup.ts"],
    css: false,
    // Strato ships ESM that imports CSS, so let Vite transform it.
    server: { deps: { inline: [/@dynatrace\/strato-/] } },
  },
});
