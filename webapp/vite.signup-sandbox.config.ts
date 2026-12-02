import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, mergeConfig } from "vite";
import base from "./vite.config.ts";

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(() => {
  const metadata = process.env.MPP_SIGNUP_COUNTRIES_FILE;
  if (!metadata) throw new Error("Configurer MPP_SIGNUP_COUNTRIES_FILE avec la liste publique des indicatifs.");
  const countries: unknown = JSON.parse(fs.readFileSync(metadata, "utf8"));
  if (!Array.isArray(countries) || countries[0]?.code !== "CI" || !countries.every(
    (country) => country && /^[A-Z]{2}$/.test(country.code) && /^\+\d{1,4}$/.test(country.callingCode) && typeof country.name === "string",
  )) {
    throw new Error("Liste des indicatifs de test invalide.");
  }
  return mergeConfig(base, {
    base: "/recette-inscription/",
    define: { __MPP_SIGNUP_COUNTRIES__: JSON.stringify(countries) },
    build: { outDir: "dist", rollupOptions: { input: path.join(root, "recette-inscription.html") } },
  });
});
