import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useDialog } from '../context/DialogContext';
import { useAutoDismiss, useNotice, type Notice, type Tone } from '../context/NoticeContext';
import { apiEvents } from '../lib/api';
import { Icon } from './ui';

const ICON: Record<Tone, string> = { ok: 'check_circle', warn: 'warning', bad: 'error', busy: 'hourglass_top', due: 'alarm', info: 'notifications_active' };

/** แจ้งเตือนด้านบนจอทุกหน้า ใช้ popover เพื่อให้ลอยเหนือหน้าต่างที่เปิดอยู่ */
export function Toast() {
  const { notices } = useNotice();
  const { dialog } = useDialog();
  const ref = useRef<HTMLDivElement>(null);
  // ข้อผิดพลาดแสดงในหน้าต่างเอง ส่วนเรื่องที่ไม่ได้มาจากการกด รอให้กรอกฟอร์มเสร็จก่อนค่อยเด้ง
  const list = notices.filter((n) => !(dialog && ['bad', 'due', 'info'].includes(n.tone)));
  const any = list.length > 0;
  // หน้าต่างที่เปิดทีหลังจะทับ จึงต้องเปิด popover ใหม่ให้กลับมาอยู่บนสุด
  useEffect(() => {
    const el = ref.current;
    if (!any || !el?.showPopover) return;
    el.showPopover();
    return () => el.hidePopover();
  }, [any, dialog]);
  return <div ref={ref} popover="manual" className="toasts"><div role="status" className="contents">{list.map((n) => <ToastItem key={n.id} notice={n} inDialog={dialog !== null} />)}</div></div>;
}

/** ตอนมีหน้าต่างเปิดอยู่ กดแจ้งเตือนไม่ได้ (นิ้วจะไปโดนหน้าต่างข้างใต้) จึงไม่โชว์ปุ่มปิด */
function ToastItem({ notice: n, inDialog }: { notice: Notice; inDialog: boolean }) {
  const { dismiss } = useNotice();
  useAutoDismiss(n, inDialog);
  const [title, ...detail] = n.text.split('\n');
  return (
    <div className={`toast ${n.tone}`} data-tone={n.tone}><Icon name={ICON[n.tone]} className="tone" />
      <div className="flex-1 min-w-0 self-center break-words"><p className="text-title-md">{title}</p>{detail.length > 0 && <p className="text-body-md whitespace-pre-line">{detail.join('\n')}</p>}</div>
      {!inDialog && <button type="button" aria-label="ปิดแจ้งเตือน" onClick={() => dismiss(n.id)}><Icon name="close" /></button>}</div>
  );
}

let offline = false; // เรียกเซิร์ฟเวอร์ไม่ได้
const watch = (cb: () => void) => {
  const set = (v: boolean) => () => { if (offline !== v) { offline = v; cb(); } };
  const on = set(false), off = set(true);
  apiEvents.addEventListener('online', on);
  apiEvents.addEventListener('offline', off);
  // เครื่องหลุด Wi-Fi: ตัวดึงข้อมูลหยุดเองโดยไม่มี error จึงต้องฟังจากเบราว์เซอร์ด้วย
  addEventListener('online', cb);
  addEventListener('offline', cb);
  return () => { apiEvents.removeEventListener('online', on); apiEvents.removeEventListener('offline', off); removeEventListener('online', cb); removeEventListener('offline', cb); };
};
const isOffline = () => offline || !navigator.onLine;
export const OfflineBanner = () => (useSyncExternalStore(watch, isOffline) ? <div role="alert" className="offline">เชื่อมต่อระบบไม่ได้ ข้อมูลบนจออาจไม่ล่าสุด</div> : null);
