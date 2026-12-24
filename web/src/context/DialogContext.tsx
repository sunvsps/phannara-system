import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { useNotice } from './NoticeContext';

interface OpenDialog { element: ReactElement; key: number }
interface DialogApi {
  dialog: OpenDialog | null; open: (dialog: ReactElement) => void;
  /** ปิดทันที ใช้หลังบันทึกแล้ว */
  close: () => void;
  /** ผู้ใช้ขอปิด ถ้ากรอกค้างไว้ให้ถามก่อน */
  leave: () => void; stay: () => void; asking: boolean;
  /** มีข้อมูลที่กรอกแล้วยังไม่ได้บันทึก */
  touch: () => void;
}
const warnUnload = (e: BeforeUnloadEvent) => e.preventDefault();
const Context = createContext<DialogApi | null>(null);

/** เปิดได้ทีละหน้าต่าง เปิดอันใหม่จะแทนอันเดิม ปิดแล้วโฟกัสกลับไปที่ปุ่มที่เปิด */
export function DialogProvider({ children }: { children: ReactNode }) {
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const dirty = useRef(false);
  const [asking, setAsking] = useState(false);
  const { clear } = useNotice();
  // เตือนตอนรีเฟรชหรือปิดแท็บ เฉพาะช่วงที่มีข้อมูลค้างจริง
  const mark = useCallback((on: boolean) => {
    dirty.current = on;
    if (on) addEventListener('beforeunload', warnUnload); else { removeEventListener('beforeunload', warnUnload); setAsking(false); }
  }, []);
  const touch = useCallback(() => mark(true), [mark]);
  const stay = useCallback(() => setAsking(false), []);
  const open = useCallback((element: ReactElement) => {
    clear('bad');
    mark(false);
    const from = document.activeElement as HTMLElement | null;
    if (!from?.closest('dialog')) opener.current = from;
    setDialog((d) => ({ element, key: (d?.key ?? 0) + 1 }));
  }, [clear, mark]);
  const close = useCallback(() => {
    clear('bad');
    mark(false);
    setDialog(null);
    requestAnimationFrame(() => { if (opener.current?.isConnected) opener.current.focus({ preventScroll: true }); });
  }, [clear, mark]);
  const leave = useCallback(() => { if (dirty.current) setAsking(true); else close(); }, [close]);
  return <Context value={useMemo(() => ({ dialog, open, close, leave, stay, asking, touch }), [dialog, open, close, leave, stay, asking, touch])}>{children}</Context>;
}
/** จุดที่วาดหน้าต่าง อยู่ใน AppLayout หน้าต่างจึงใช้ข้อมูลของวันได้ และหายไปเองเมื่อออกจากระบบ */
export function DialogHost() {
  const { dialog, close } = useDialog();
  useEffect(() => close, [close]);
  return dialog && <div key={dialog.key}>{dialog.element}</div>;
}
export const useDialog = () => useContext(Context)!;
