import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export interface Notice { text: string; bad: boolean; id: number }
interface NoticeApi { notice: Notice | null; notify: (text: string, bad?: boolean) => void; clear: () => void }
const Context = createContext<NoticeApi | null>(null);

/** ข้อความสั้นๆ หลังทำรายการ ถ้ามีหน้าต่างเปิดอยู่ Modal จะแสดงข้อความนี้ในตัวเอง */
export function NoticeProvider({ children }: { children: ReactNode }) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const notify = useCallback((text: string, bad = false) => setNotice((n) => ({ text, bad, id: (n?.id ?? 0) + 1 })), []);
  const clear = useCallback(() => setNotice(null), []);
  useEffect(() => { if (!notice) return; const t = setTimeout(clear, notice.bad ? 8000 : 4500); return () => clearTimeout(t); }, [notice, clear]);
  return <Context value={useMemo(() => ({ notice, notify, clear }), [notice, notify, clear])}>{children}</Context>;
}
export const useNotice = () => useContext(Context)!;
