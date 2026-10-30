import { defineConfig } from "vite";
import path from "node:path";
import tailwind from "@tailwindcss/postcss";
export default defineConfig({root:path.resolve("tests/fixtures/baserow-crm"),css:{postcss:{plugins:[tailwind()]}},
  resolve:{alias:[{find:"@/lib/baserow/actions",replacement:path.resolve("tests/fixtures/baserow-crm/actions.ts")},
    {find:"next/navigation",replacement:path.resolve("tests/fixtures/baserow-crm/navigation.ts")},{find:"@",replacement:path.resolve(".")}]},
  server:{host:"127.0.0.1",port:3105,strictPort:true,fs:{allow:[path.resolve(".")]}}});
