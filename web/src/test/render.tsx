import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { AppRoutes, createClient } from '../App';
import { Toast } from '../components/Notices';
import { DialogProvider } from '../context/DialogContext';
import { NoticeProvider } from '../context/NoticeContext';
import { SessionProvider } from '../context/SessionContext';

export interface Sent { method: string; path: string; body: Record<string, unknown> | undefined }
type Answer = unknown | ((sent: Sent) => unknown);
/** ตอบกลับพร้อมสถานะ เช่น fail(409, 'คิวนี้จ่ายเงินแล้ว') */
export const fail = (status: number, error: string) => new Response(JSON.stringify({ error }), { status });

/** เปิดทั้งแอปที่ route นี้ โดยจำลองคำตอบของ API ด้วย 'METHOD /path' คืนรายการที่หน้าจอส่งไป */
export function renderApp(route: string, answers: Record<string, Answer>) {
  const sent: Sent[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const s = { method: init.method ?? 'GET', path: url.replace('/api', ''), body: init.body ? JSON.parse(String(init.body)) : undefined };
    if (s.method !== 'GET') sent.push(s);
    const answer = answers[`${s.method} ${s.path}`] ?? answers[`${s.method} ${s.path.split('?')[0]}`];
    if (answer === undefined) return fail(404, `ไม่มีคำตอบจำลองของ ${s.method} ${s.path}`);
    const value = await (typeof answer === 'function' ? answer(s) : answer);
    return value instanceof Response ? value : new Response(JSON.stringify(value));
  });
  vi.stubGlobal('scrollTo', () => {});
  render(<QueryClientProvider client={createClient()}><NoticeProvider><SessionProvider><DialogProvider><MemoryRouter initialEntries={[route]}><AppRoutes /><Toast /></MemoryRouter></DialogProvider></SessionProvider></NoticeProvider></QueryClientProvider>);
  return sent;
}
export const RECEPTION = { username: 'reception', name: 'นก', role: 'reception' };
export const OWNER = { username: 'owner', name: 'แม่', role: 'owner' };
