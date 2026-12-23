import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, apiEvents, get } from '../lib/api';
import { clearDrafts } from '../features/money/ClosingDraft';
import type { Me } from '../types';

interface SessionApi { me: Me | null; ready: boolean; login: (username: string, password: string) => Promise<Me>; logout: () => Promise<void> }
const Context = createContext<SessionApi | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [ready, setReady] = useState(false);
  const client = useQueryClient();
  const leave = useCallback(() => { setMe(null); client.clear(); clearDrafts(); }, [client]);
  useEffect(() => {
    get<Me>('/me').then(setMe, () => {}).finally(() => setReady(true));
    apiEvents.addEventListener('unauthorized', leave);
    return () => apiEvents.removeEventListener('unauthorized', leave);
  }, [leave]);
  const value = useMemo<SessionApi>(() => ({
    me, ready,
    login: async (username, password) => { const user = await api<Me>('POST', '/login', { username, password }); setMe(user); return user; },
    logout: async () => { await api('POST', '/logout').catch(() => {}); leave(); },
  }), [me, ready, leave]);
  return <Context value={value}>{children}</Context>;
}
export const useSession = () => useContext(Context)!;
export const useIsOwner = () => useSession().me?.role === 'owner';
/** ทางเข้าหลักของแต่ละบทบาท */
export const baseOf = (me: Me) => (me.role === 'owner' ? '/owner' : '/reception');
export const homeOf = (me: Me) => (me.role === 'owner' ? '/owner/accounts/today' : '/reception/queue');
