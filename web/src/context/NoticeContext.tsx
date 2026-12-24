import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

/** ok = สำเร็จ, warn = สำเร็จแต่มีเรื่องต้องรู้, bad = ไม่สำเร็จ, busy = กำลังทำ, due = ถึงเวลาของลูกค้า, info = คนอื่นทำรายการ */
export type Tone = 'ok' | 'warn' | 'bad' | 'busy' | 'due' | 'info';
/** บรรทัดแรกคือหัวข้อ บรรทัดถัดไปคือรายละเอียด */
export interface Notice { text: string; tone: Tone; id: number }
interface NoticeApi { notices: Notice[]; notify: (text: string, tone?: Tone) => void; dismiss: (id: number) => void; clear: (tone: Tone) => void }
const Context = createContext<NoticeApi | null>(null);

const SHOW_MS: Record<Tone, number> = { ok: 6000, warn: 10_000, bad: 10_000, busy: 60_000, due: 120_000, info: 12_000 };
const MAX = 3;
let lastId = 0;

/** แจ้งเตือนหลังทำรายการ ซ้อนกันได้ 3 อัน ส่วนข้อผิดพลาดของฟอร์มที่เปิดอยู่ Modal จะแสดงในตัวเอง */
export function NoticeProvider({ children }: { children: ReactNode }) {
  const [notices, setNotices] = useState<Notice[]>([]);
  const dismiss = useCallback((id: number) => setNotices((l) => l.filter((n) => n.id !== id)), []);
  const clear = useCallback((tone: Tone) => setNotices((l) => (l.some((n) => n.tone === tone) ? l.filter((n) => n.tone !== tone) : l)), []);
  const notify = useCallback((text: string, tone: Tone = 'ok') => {
    const id = ++lastId;
    // ข้อความเดิมไม่ซ้อนซ้ำ และข้อผิดพลาดเก่าหายไปเมื่อมีผลใหม่
    setNotices((l) => {
      const next = [...l.filter((n) => n.text !== text && n.tone !== 'bad'), { text, tone, id }];
      // เกินจำนวนให้เอาอันเก่าออก แต่เก็บเรื่องถึงเวลาของลูกค้าไว้ก่อน
      while (next.length > MAX) next.splice(Math.max(0, next.findIndex((n) => n.tone !== 'due')), 1);
      return next;
    });
  }, []);
  return <Context value={useMemo(() => ({ notices, notify, dismiss, clear }), [notices, notify, dismiss, clear])}>{children}</Context>;
}
export const useNotice = () => useContext(Context)!;

/** หายเองเมื่อครบเวลา แต่ละอันนับเวลาของตัวเอง ถ้ามีหน้าต่างเปิดอยู่ให้หายเร็วขึ้น จะได้ไม่บังหัวหน้าต่าง */
export function useAutoDismiss({ id, tone }: Notice, inDialog: boolean) {
  const { dismiss } = useNotice();
  useEffect(() => { const t = setTimeout(() => dismiss(id), inDialog && tone !== 'busy' ? 3000 : SHOW_MS[tone]); return () => clearTimeout(t); }, [id, tone, inDialog, dismiss]);
}
