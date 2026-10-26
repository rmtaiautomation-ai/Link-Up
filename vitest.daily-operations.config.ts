import {defineConfig} from "vitest/config";
import base from "./vitest.config";
export default defineConfig({...base,test:{...base.test,include:["tests/live/daily-operations.acceptance.ts"],testTimeout:210_000,hookTimeout:60_000}});
