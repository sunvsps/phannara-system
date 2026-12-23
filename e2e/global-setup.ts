import { request } from '@playwright/test';
import { PASSWORD, PORT, sessionFile } from './settings';

export default async function globalSetup() {
  for (const username of ['owner', 'reception']) {
    const api = await request.newContext({ baseURL: `http://127.0.0.1:${PORT}` });
    const r = await api.post('/api/login', { data: { username, password: PASSWORD } });
    if (!r.ok()) throw new Error(`เข้าสู่ระบบ ${username} ไม่ได้: ${r.status()}`);
    await api.storageState({ path: sessionFile(username) });
    await api.dispose();
  }
}
