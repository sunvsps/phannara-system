import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError, apiEvents, get, messageOf } from '../lib/api';
import { clearDrafts } from '../features/money/ClosingDraft';
import type { Me } from '../types';
import { useNotice } from './NoticeContext';

interface SessionApi { me: Me | null; ready: boolean; login: (username: string, password: string) => Promise<Me>; logout: () => Promise<void> }
const Context = createContext<SessionApi | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [ready, setReady] = useState(false);
  const client = useQueryClient();
  const { notify } = useNotice();
  const leave = useCallback(() => { setMe(null); client.clear(); clearDrafts(); }, [client]);
  useEffect(() => {
    get<Me>('/me').then(setMe, () => {}).finally(() => setReady(true));
  }, []);
  // หมดเวลาเข้าใช้ระหว่างทำงาน ต้องบอกว่าทำไมถึงเด้งไปหน้าเข้าสู่ระบบ
  useEffect(() => {
    const expired = () => { if (me) notify('หมดเวลาเข้าใช้งาน\nเข้าสู่ระบบอีกครั้ง รายการที่ยังไม่ขึ้นว่าบันทึกแล้วต้องทำใหม่', 'warn'); leave(); };
    apiEvents.addEventListener('unauthorized', expired);
    return () => apiEvents.removeEventListener('unauthorized', expired);
  }, [me, leave, notify]);
  const value = useMemo<SessionApi>(() => ({
    me, ready,
    login: async (username, password) => { const user = await api<Me>('POST', '/login', { username, password }); setMe(user); return user; },
    logout: async () => { 
      try { await api('POST', '/logout'); } catch (e) {
        if (!(e instanceof ApiError && e.status === 401)) return notify(`ยังไม่ได้ออกจากระบบ\n${messageOf(e)}`, 'bad');
      }
      leave();
      notify('ออกจากระบบแล้ว');
    },
  }), [me, ready, leave, notify]);
  return <Context value={value}>{children}</Context>;
}
export const useSession = () => useContext(Context)!;
export const useIsOwner = () => useSession().me?.role === 'owner';
/** ทางเข้าหลักของแต่ละบทบาท */
export const baseOf = (me: Me) => (me.role === 'owner' ? '/owner' : '/reception');
export const homeOf = (me: Me) => (me.role === 'owner' ? '/owner/accounts/today' : '/reception/queue');
