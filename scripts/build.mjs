import { build } from 'vite';
import react from '@vitejs/plugin-react';
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const distDir = resolve(root, 'dist');

async function main() {
  if (existsSync(distDir)) {
    rmSync(distDir, { recursive: true, force: true });
  }
  mkdirSync(distDir, { recursive: true });

  console.log('1/3 Building Popup & Options UI...');
  await build({
    root,
    base: './',
    plugins: [react()],
    publicDir: 'public',
    build: {
      outDir: 'dist',
      emptyOutDir: false,
      sourcemap: false,
      rollupOptions: {
        input: {
          popup: resolve(root, 'popup.html'),
          options: resolve(root, 'options.html'),
        },
        output: {
          entryFileNames: 'assets/[name].js',
          chunkFileNames: 'assets/[name]-[hash].js',
          assetFileNames: 'assets/[name]-[hash][extname]',
        },
      },
    },
  });

  console.log('2/3 Building Background Service Worker...');
  await build({
    root,
    publicDir: false,
    build: {
      outDir: 'dist',
      emptyOutDir: false,
      sourcemap: false,
      lib: {
        entry: resolve(root, 'src/background/index.ts'),
        formats: ['es'],
        fileName: () => 'background.js',
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });

  console.log('3/3 Building Content Script (IIFE)...');
  await build({
    root,
    publicDir: false,
    build: {
      outDir: 'dist',
      emptyOutDir: false,
      sourcemap: false,
      lib: {
        entry: resolve(root, 'src/content/index.ts'),
        name: 'CrossLensContent',
        formats: ['iife'],
        fileName: () => 'content.js',
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });

  // Ensure manifest & icons are present in dist
  cpSync(resolve(root, 'public/manifest.json'), resolve(distDir, 'manifest.json'));
  if (existsSync(resolve(root, 'public/icons'))) {
    cpSync(resolve(root, 'public/icons'), resolve(distDir, 'icons'), { recursive: true });
  }

  console.log('\nBuild complete! Load dist/ in chrome://extensions');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
