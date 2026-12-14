import { defineConfig, globalIgnores } from "eslint/config";
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";

export default defineConfig([
  // Keep the starter on the flat config export that actually runs under the pinned ESLint/Next toolchain.
  ...nextCoreWebVitals,
  {
    rules: {
      // Marketing/UX copy uses plain apostrophes and quotes in JSX text.
      // JSX text is text, not HTML, so this rule only adds escaping noise.
      "react/no-unescaped-entities": "off",
    },
  },
  {
    // The workspace hydrates theme/URL state from localStorage and location
    // after mount (must be an effect for hydration safety) and clears stale
    // list state synchronously before refetching. Restructuring to the
    // compiler-preferred patterns is a larger follow-up; this rule only
      // flags render cascading, not correctness.
    files: ["src/components/workspace.tsx"],
    rules: { "react-hooks/set-state-in-effect": "off" },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts"]),
]);
