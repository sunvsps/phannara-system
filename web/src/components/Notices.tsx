import { useSyncExternalStore } from 'react';
import { useDialog } from '../context/DialogContext';
import { useNotice } from '../context/NoticeContext';
import { apiEvents } from '../lib/api';

export function Toast() {
  const { notice } = useNotice();
  const isOpen = useDialog().dialog !== null;
  return <div role="status" className={`toast ${notice && !isOpen ? 's' : ''}`}>{isOpen ? '' : notice?.text}</div>;
}

let offline = false;
const watch = (cb: () => void) => {
  const set = (v: boolean) => () => { if (offline !== v) { offline = v; cb(); } };
  const on = set(false), off = set(true);
  apiEvents.addEventListener('online', on);
  apiEvents.addEventListener('offline', off);
  return () => { apiEvents.removeEventListener('online', on); apiEvents.removeEventListener('offline', off); };
};
export const OfflineBanner = () => (useSyncExternalStore(watch, () => offline) ? <div role="alert" className="offline">เชื่อมต่อระบบไม่ได้ ข้อมูลบนจออาจไม่ล่าสุด</div> : null);
