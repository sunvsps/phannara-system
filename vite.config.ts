import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  root: here('./web'),
  plugins: [react()],
  build: { outDir: here('./dist'), emptyOutDir: true },
  // npm run dev:web: หน้าบ้านแบบแก้แล้วเห็นทันที ส่วน API วิ่งไปที่เซิร์ฟเวอร์พอร์ต 3100
  server: { port: 5173, host: '127.0.0.1', proxy: { '/api': 'http://127.0.0.1:3100' } },
  test: { environment: 'jsdom', setupFiles: here('./web/src/test/setup.ts'), include: ['src/**/*.test.{ts,tsx}'] },
});
