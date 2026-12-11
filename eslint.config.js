import globals from "globals";
import react from "eslint-plugin-react";
const unused = ["error", { argsIgnorePattern: "^_", caughtErrors: "none" }];
export default [
  { ignores: ["**/dist/**", "**/node_modules/**", "coverage/**"] },
  {
    files: ["**/*.js", "**/*.jsx"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      "no-undef": "error",
      "no-unused-vars": unused,
      "no-unreachable": "error",
      "no-duplicate-case": "error",
      "no-dupe-keys": "error",
      "no-constant-binary-expression": "error",
    },
  },
  {
    files: ["backend/**/*.js", "*.js", "frontend/*.js"],
    languageOptions: { globals: globals.node },
  },
  {
    files: ["frontend/src/**/*.{js,jsx}"],
    languageOptions: { globals: globals.browser },
    plugins: { react },
    settings: { react: { version: "detect" } },
    rules: {
      "react/jsx-uses-vars": "error",
      "react/no-unknown-property": "error",
    },
  },
];
