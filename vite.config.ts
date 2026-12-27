import fs from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const pkg = JSON.parse(
  fs.readFileSync(new URL('./package.json', import.meta.url), 'utf-8')
) as { version: string };

const builtAt = new Date().toISOString();
const buildId = builtAt.replace(/[-:T]/g, '').slice(0, 14);

const emitVersionJsonPlugin: Plugin = {
  name: 'emit-version-json',
  apply: 'build',
  generateBundle() {
    this.emitFile({
      type: 'asset',
      fileName: 'version.json',
      source: JSON.stringify(
        {
          version: pkg.version,
          buildId,
          builtAt,
        },
        null,
        2
      ),
    });
  },
};

export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __APP_BUILD_ID__: JSON.stringify(buildId),
    __APP_BUILD_TIME__: JSON.stringify(builtAt),
  },
  plugins: [react(), tailwindcss(), emitVersionJsonPlugin],
  server: {
    port: 3000,
    host: true,
  },
});
