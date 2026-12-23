import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { useNotice } from './NoticeContext';

interface OpenDialog { element: ReactElement; key: number }
interface DialogApi { dialog: OpenDialog | null; open: (dialog: ReactElement) => void; close: () => void }
const Context = createContext<DialogApi | null>(null);

/** เปิดได้ทีละหน้าต่าง เปิดอันใหม่จะแทนอันเดิม ปิดแล้วโฟกัสกลับไปที่ปุ่มที่เปิด */
export function DialogProvider({ children }: { children: ReactNode }) {
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const { clear } = useNotice();
  const open = useCallback((element: ReactElement) => {
    clear();
    const from = document.activeElement as HTMLElement | null;
    if (!from?.closest('dialog')) opener.current = from;
    setDialog((d) => ({ element, key: (d?.key ?? 0) + 1 }));
  }, [clear]);
  const close = useCallback(() => {
    setDialog(null);
    requestAnimationFrame(() => { if (opener.current?.isConnected) opener.current.focus({ preventScroll: true }); });
  }, []);
  return <Context value={useMemo(() => ({ dialog, open, close }), [dialog, open, close])}>{children}</Context>;
}
/** จุดที่วาดหน้าต่าง อยู่ใน AppLayout หน้าต่างจึงใช้ข้อมูลของวันได้ และหายไปเองเมื่อออกจากระบบ */
export function DialogHost() {
  const { dialog, close } = useDialog();
  useEffect(() => close, [close]);
  return dialog && <div key={dialog.key}>{dialog.element}</div>;
}
export const useDialog = () => useContext(Context)!;
