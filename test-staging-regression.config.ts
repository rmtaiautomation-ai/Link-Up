import {mergeConfig,defineConfig} from 'vitest/config';
import config from './vitest.config';
export default mergeConfig(config,defineConfig({test:{setupFiles:['tests/policy/no-external-network.ts']}}));
