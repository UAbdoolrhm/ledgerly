import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Documented decision (see docs/FRONTEND.md): this app intentionally uses
      // synchronous setState inside effects for post-hydration external-store
      // sync (theme), session bootstrapping, dialog reset-on-open and loading
      // initialization. These are subscription/bootstrap patterns where deferring
      // to an event would lose correctness; restructuring them risks hydration
      // mismatches. All other react-hooks rules remain enabled.
      "react-hooks/set-state-in-effect": "off",
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
