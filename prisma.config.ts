import { defineConfig } from 'prisma/config';

try { process.loadEnvFile(); } catch { /* บนเซิร์ฟเวอร์จริงใช้ตัวแปรของระบบ ไม่มีไฟล์ .env */ }

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
