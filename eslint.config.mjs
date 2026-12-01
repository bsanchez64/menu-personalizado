import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Cargamos datos de Supabase al abrir cada pantalla (useEffect + setState). Es el patrón que usamos a propósito.
      "react-hooks/set-state-in-effect": "off",
      // Las fotos vienen de Supabase Storage; usamos <img> normal para no configurar dominios de next/image
      "@next/next/no-img-element": "off",
    },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts"]),
]);

export default eslintConfig;