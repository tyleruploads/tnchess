import js from "@eslint/js";
import tseslint from "typescript-eslint";
import unicorn from "eslint-plugin-unicorn";
import css from "@eslint/css";
import html from "@html-eslint/eslint-plugin";
import eslintConfigPrettier from "eslint-config-prettier/flat";
import globals from "globals";
import { defineConfig } from "eslint/config";

export default defineConfig([
  { ignores: ["node_modules/**", "scripts/maia3.js", "scripts/ort/**", "backend/dist/**"] },
  {
    files: ["**/*.js"],
    plugins: { js, unicorn },
    extends: ["js/recommended"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: globals.browser,
    },
    rules: {
      "unicorn/no-invalid-argument-count": "error",
      "no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
      "no-undef": "error",
      "no-use-before-define": ["error", { functions: false }],
      "no-template-curly-in-string": "error",
      "no-unmodified-loop-condition": "error",
      "no-unreachable-loop": "error",
      "no-promise-executor-return": "error",
      "array-callback-return": "error",
      "consistent-return": "error",

      eqeqeq: ["error", "always"],
      "no-var": "error",
      "prefer-const": "error",
      "prefer-template": "error",
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-param-reassign": "error",
      "no-shadow": "error",
      "no-else-return": "error",
      "default-case-last": "error",
      "dot-notation": "error",
    },
  },
  {
    files: ["**/*.ts"],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommendedTypeChecked,
    ],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      }
    },
  },
  {
    files: ["**/*.css"],
    plugins: { css },
    language: "css/css",
    extends: ["css/recommended"],
    rules: {
      "css/use-baseline": "off",
    },
  },
  {
    files: ["**/*.html"],
    plugins: { html },
    language: "html/html",
    extends: ["html/recommended"],
    rules: {
      "html/attrs-newline": "off",
      "html/element-newline": "off",
      "html/indent": "off",
      "html/no-extra-spacing-after-attrs": "off",
      "html/no-extra-spacing-tags": "off",
      "html/no-extra-spacing-text": "off",
      "html/no-multiple-empty-lines": "off",
      "html/no-trailing-spaces": "off",
      "html/quotes": "off",
      "html/require-closing-tags": "off",
      "html/use-baseline": "off",
    },
  },
  eslintConfigPrettier,
]);
