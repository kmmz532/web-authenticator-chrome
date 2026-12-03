import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

/** 本体リポジトリの共通パッケージ（サブモジュールとして配置されている前提） */
const coreDir = fileURLToPath(new URL('../packages/core/src', import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@web-authenticator/core': coreDir,
    },
  },
  root: 'src',
  publicDir: '../public',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        popup: 'src/popup/index.html',
      },
    },
  },
});
