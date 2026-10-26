import {defineConfig} from "vitest/config";
import base from "./vitest.config";
export default defineConfig({...base,test:{...base.test,include:["tests/live/daily-phase7-provider.acceptance.ts"],testTimeout:60_000,hookTimeout:60_000}});
