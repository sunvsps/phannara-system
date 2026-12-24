import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, gzip } from 'node:zlib';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

/** บีบอัดไฟล์ไว้ตั้งแต่ตอน build เซิร์ฟเวอร์ส่งตัวที่บีบแล้วได้ทันที ไม่ต้องบีบใหม่ทุกครั้ง */
const precompress: Plugin = {
  name: 'precompress', apply: 'build',
  async writeBundle({ dir }, bundle) {
    await Promise.all(Object.keys(bundle).filter((f) => /\.(js|css|html|svg)$/.test(f)).map(async (f) => {
      const path = join(dir!, f), data = await readFile(path);
      await Promise.all([promisify(brotliCompress)(data).then((x) => writeFile(`${path}.br`, x)), promisify(gzip)(data).then((x) => writeFile(`${path}.gz`, x))]);
    }));
  },
};

export default defineConfig({
  root: here('./web'),
  plugins: [react(), precompress],
  build: { outDir: here('./dist'), emptyOutDir: true },
  // npm run dev:web: หน้าบ้านแบบแก้แล้วเห็นทันที ส่วน API วิ่งไปที่เซิร์ฟเวอร์พอร์ต 3000
  server: { port: 5173, host: '127.0.0.1', fs: { allow: [here('.')] }, proxy: { '/api': 'http://127.0.0.1:3000' } },
  test: { environment: 'jsdom', setupFiles: here('./web/src/test/setup.ts'), include: ['src/**/*.test.{ts,tsx}'] },
});
