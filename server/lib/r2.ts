// Cloudflare R2 (S3 API) bucket ต้องปิด public access รูปใบกรอกมีข้อมูลสุขภาพของลูกค้า
import { AwsClient } from 'aws4fetch';

export interface R2 {
  put(key: string, bytes: Uint8Array<ArrayBuffer>): Promise<void>;
  /** null = ไม่มีไฟล์นี้ */
  get(key: string): Promise<Buffer | null>;
  remove(key: string): Promise<void>;
}

const KEYS = ['R2_ENDPOINT', 'R2_BUCKET', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY'] as const;

/** ไม่ได้ตั้งค่าเลย = null (เครื่องพัฒนา) ตั้งไม่ครบถือว่าผิด จะได้รู้ตั้งแต่เปิดเซิร์ฟเวอร์ */
export function r2FromEnv(env: Record<string, string | undefined>): R2 | null {
  const missing = KEYS.filter((k) => !env[k]);
  if (missing.length === KEYS.length) return null;
  if (missing.length) throw new Error(`R2 settings missing: ${missing.join(', ')}`);
  const client = new AwsClient({ accessKeyId: env.R2_ACCESS_KEY_ID!, secretAccessKey: env.R2_SECRET_ACCESS_KEY!, service: 's3', region: 'auto', retries: 2 });
  const base = `${env.R2_ENDPOINT!.replace(/\/+$/, '')}/${env.R2_BUCKET}`;
  const send = async (method: string, key: string, body?: Uint8Array<ArrayBuffer>) => {
    const r = await client.fetch(`${base}/${key}`, { method, body, headers: body && { 'Content-Type': 'image/jpeg' }, signal: AbortSignal.timeout(15_000) });
    if (!r.ok && r.status !== 404) throw new Error(`R2 ${method} ${r.status}: ${(await r.text()).slice(0, 300)}`);
    return r;
  };
  return {
    async put(key, bytes) { if (!(await send('PUT', key, bytes)).ok) throw new Error(`R2 bucket not found: ${env.R2_BUCKET}`); },
    async get(key) { const r = await send('GET', key); return r.ok ? Buffer.from(await r.arrayBuffer()) : null; },
    async remove(key) { await send('DELETE', key); },
  };
}
