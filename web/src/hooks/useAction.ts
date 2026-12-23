import { useQueryClient } from '@tanstack/react-query';
import { messageOf } from '../lib/api';
import { useDialog } from '../context/DialogContext';
import { useNotice } from '../context/NoticeContext';

let working = false; // กันกดซ้ำระหว่างรอระบบ ใช้ร่วมกันทั้งแอป

/**
 * ทำรายการแล้วดึงข้อมูลใหม่เสมอ สำเร็จแล้วปิดหน้าต่างและแจ้งผล
 * ถ้าไม่สำเร็จให้ฟอร์มค้างไว้ ไม่ต้องกรอกใหม่
 */
export function useAction() {
  const client = useQueryClient();
  const { notify } = useNotice();
  const { close } = useDialog();
  return async <T,>(run: () => Promise<T>, done?: string | ((r: T) => string), { keepOpen = false } = {}) => {
    if (working) return false;
    working = true;
    let ok = false;
    try {
      const r = await run();
      ok = true;
      if (!keepOpen) close();
      const warning = (r as { warning?: string } | null)?.warning;
      const text = warning || (typeof done === 'function' ? done(r) : done);
      if (text) notify(text);
    } catch (e) { notify(messageOf(e), true); }
    await client.invalidateQueries();
    working = false;
    return ok;
  };
}
