import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // @pm-amm/sdk's ESM build does `import { BN } from "@anchor-lang/core"` (CJS),
    // which raw Node ESM rejects; let Vite transform it instead.
    server: { deps: { inline: ["@pm-amm/sdk"] } },
  },
});
