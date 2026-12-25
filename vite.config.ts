import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { testTimeout: 40000 }, base: './', build: { target: 'es2022', chunkSizeWarningLimit: 1500, assetsInlineLimit: 2048 } });
