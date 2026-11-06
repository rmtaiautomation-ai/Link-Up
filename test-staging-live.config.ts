import {defineConfig} from 'vitest/config';
import path from 'node:path';
export default defineConfig({resolve:{alias:{'@':path.resolve('.'),'server-only':path.resolve('tests/policy/empty-mock.ts')}},test:{include:['tests/live/baserow-staging-read-only.acceptance.ts'],fileParallelism:false,testTimeout:90000}});
