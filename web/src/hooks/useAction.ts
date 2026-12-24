import { useQueryClient } from '@tanstack/react-query';
import { ApiError, messageOf } from '../lib/api';
import { useDialog } from '../context/DialogContext';
import { useNotice } from '../context/NoticeContext';

const BUSY = 'กำลังทำรายการ รอสักครู่\nยังไม่ต้องกดซ้ำ';
let working = false; // กันกดซ้ำระหว่างรอระบบ ใช้ร่วมกันทั้งแอป

/**
 * ทำรายการแล้วดึงข้อมูลใหม่เสมอ สำเร็จแล้วปิดหน้าต่างและแจ้งผล
 * ถ้าไม่สำเร็จให้ฟอร์มค้างไว้ ไม่ต้องกรอกใหม่ ถ้าช้าหรือกดซ้อนให้บอกว่ากำลังบันทึก
 */
export function useAction() {
  const client = useQueryClient();
  const { notify, clear } = useNotice();
  const { close } = useDialog();
  return async <T,>(run: () => Promise<T>, done: string | ((r: T) => string), { keepOpen = false } = {}) => {
    if (working) { notify(BUSY, 'busy'); return false; }
    working = true;
    const slow = setTimeout(() => notify(BUSY, 'busy'), 600);
    let ok = false;
    try {
      const r = await run();
      ok = true;
      if (!keepOpen) close();
      const warning = (r as { warning?: string } | null)?.warning;
      const text = typeof done === 'function' ? done(r) : done;
      notify(warning ? `${text}\n${warning}` : text, warning ? 'warn' : 'ok');
    } catch (e) { if (!(e instanceof ApiError && e.status === 401)) notify(messageOf(e), 'bad'); } // 401 SessionProvider แจ้งเอง
    clearTimeout(slow);
    try { await client.invalidateQueries(); } finally { working = false; clear('busy'); }
    return ok;
  };
}
