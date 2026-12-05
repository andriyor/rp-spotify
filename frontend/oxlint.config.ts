import nkzw from "@nkzw/oxlint-config";
import { defineConfig } from "oxlint";

export default defineConfig({
  extends: [nkzw],
  env: nkzw.env, // env isn't inherited through extends (oxc#20087)
  rules: {
    "oxc/no-barrel-file": "error",
    // kept from the old .oxlintrc.json; nkzw doesn't set it
    "react/only-export-components": ["warn", { allowConstantExport: true }],
  },
});
