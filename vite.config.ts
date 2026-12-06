import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { createManifest } from './manifest.config';
import { isLoopbackBrowserLink } from '../packages/core/src/browserLink';

/** 本体リポジトリの共通パッケージ（サブモジュールとして配置されている前提） */
const coreDir = fileURLToPath(new URL('../packages/core/src', import.meta.url));
const webUiDir = fileURLToPath(new URL('../src/app', import.meta.url));
const publicDir = fileURLToPath(new URL('./public', import.meta.url));
const developmentOutputDirs: Partial<Record<string, string>> = {
  development: '../dist-dev',
  'development-production': '../dist-dev-production',
};

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8')) as { version: string };

/** 環境変数から manifest.json を生成して出力する */
function manifestPlugin(apiBaseUrl: string): Plugin {
  return {
    name: 'web-authenticator-manifest',
    buildStart() {
      if (this.meta.watchMode) this.addWatchFile(publicDir);
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'manifest.json',
        source: JSON.stringify(createManifest(apiBaseUrl, pkg.version), null, 2),
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const developmentOutDir = developmentOutputDirs[mode];
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  if (!env.VITE_API_BASE_URL) {
    throw new Error('VITE_API_BASE_URL is not set. Copy .env.example to .env and set the API URL.');
  }

  return {
    plugins: [react(), manifestPlugin(env.VITE_API_BASE_URL)],
    envDir: process.cwd(),
    root: 'src',
    publicDir,
    resolve: {
      dedupe: ['react', 'react-dom', '@emotion/react', '@emotion/styled'],
      alias: {
        '@web-authenticator/core': coreDir,
        '@web-authenticator/web': webUiDir,
      },
    },
    build: {
      outDir: developmentOutDir ?? '../dist',
      sourcemap: developmentOutDir !== undefined,
      emptyOutDir: true,
      rollupOptions: {
        input: {
          popup: fileURLToPath(new URL('./src/popup/index.html', import.meta.url)),
          passkey: fileURLToPath(new URL('./src/passkey.html', import.meta.url)),
          'browser-link-worker': fileURLToPath(new URL('./src/browserLinkWorker.ts', import.meta.url)),
          ...(mode === 'development' && {
            demo: fileURLToPath(new URL('./src/demo.html', import.meta.url)),
          }),
          ...(isLoopbackBrowserLink(new URL(env.VITE_API_BASE_URL)) && {
            'browser-link': fileURLToPath(new URL('./src/browser-link.html', import.meta.url)),
          }),
        },
        output: {
          entryFileNames: (chunk) => chunk.name === 'browser-link-worker' ? '[name].js' : 'assets/[name]-[hash].js',
        },
      },
    },
  };
});
