// ฐานข้อมูลทดสอบที่ว่างเปล่า + แอปที่คุมเวลาได้ ใช้ร่วมกันทุกไฟล์เทส
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { seed } from '../prisma/seed.ts';
import { buildApp } from '../server/app.ts';
import { createDb } from '../server/lib/db.ts';
import type { R2 } from '../server/lib/r2.ts';

export function testDatabaseUrl() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url || !/test/.test(new URL(url).pathname)) throw new Error('TEST_DATABASE_URL must point to a test database');
  return url;
}

export async function resetDatabase(url: string, users: { OWNER_PASSWORD: string; RECEPTION_PASSWORD: string }) {
  const db = createDb(url);
  await db.$executeRaw`DROP SCHEMA IF EXISTS public CASCADE`;
  await db.$executeRaw`CREATE SCHEMA public`;
  await promisify(execFile)('node_modules/.bin/prisma', ['migrate', 'deploy'], { env: { ...process.env, DATABASE_URL: url } });
  await seed(db, users);
  return db;
}

// เทสอ่านคำตอบของ API แบบเดียวกับที่หน้าจอได้รับ
export type Json = any;
export async function startApp(now: { day: string; min: number }, r2: R2 | null = null) {
  const db = await resetDatabase(testDatabaseUrl(), { OWNER_PASSWORD: 'o', RECEPTION_PASSWORD: 'r' });
  const app = await buildApp({ db, r2, clock: () => ({ ...now }) });
  const call = async (sid: string | null | undefined, method: string, path: string, body?: object): Promise<Json> => {
    const r = await app.inject({ method: method as 'GET', url: `/api${path}`, cookies: sid ? { sid } : {}, ...(body !== undefined && { payload: body }) });
    return { status: r.statusCode, ...r.json() };
  };
  const ok = async (...args: Parameters<typeof call>): Promise<Json> => { const r = await call(...args); assert.equal(r.status, 200, JSON.stringify(r)); return r; };
  const login = async (username: string, password: string) => (await app.inject({ method: 'POST', url: '/api/login', payload: { username, password } })).cookies[0]?.value;
  return { db, app, call, ok, login, stop: async () => { await app.close(); await db.$disconnect(); } };
}
