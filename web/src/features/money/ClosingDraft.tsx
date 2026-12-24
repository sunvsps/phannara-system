import { createContext, useContext, useState, type ReactNode } from 'react';
import type { Counts, Notes } from '../../lib/accounts';
import type { Method } from '../../types';

interface Draft { counts: Counts; notes: Notes; billsChecked: boolean }
const EMPTY: Draft = { counts: {}, notes: {}, billsChecked: false };
const KEY = 'closing-draft';
const Context = createContext<{ drafts: Record<string, Draft>; save: (day: string, patch: Partial<Draft>) => void } | null>(null);

const load = (): Record<string, Draft> => { try { return JSON.parse(sessionStorage.getItem(KEY) ?? '{}'); } catch { return {}; } };
export const clearDrafts = () => sessionStorage.removeItem(KEY);

/** ยอดที่นับค้างไว้ของแต่ละวัน ไม่หายเมื่อสลับหน้าหรือรีเฟรช ลบเมื่อออกจากระบบ ต้องครอบ DialogHost ด้วย */
export function ClosingDraftProvider({ children }: { children: ReactNode }) {
  const [drafts, setDrafts] = useState(load);
  const save = (day: string, patch: Partial<Draft>) => setDrafts((all) => {
    const next = { ...all, [day]: { ...EMPTY, ...all[day], ...patch } };
    sessionStorage.setItem(KEY, JSON.stringify(next));
    return next;
  });
  return <Context value={{ drafts, save }}>{children}</Context>;
}
export function useClosingDraft(day: string) {
  const { drafts, save } = useContext(Context)!;
  const draft = drafts[day] ?? EMPTY;
  return {
    ...draft,
    save: (patch: Partial<Draft>) => save(day, patch),
    setCount: (m: Method, n: number | null) => save(day, { counts: { ...draft.counts, [m]: n }, ...(m === 'cash' && { notes: {} }) }),
  };
}
