import { Icon } from '../../components/ui';
import { useDay } from '../../context/DayContext';
import { useDialog } from '../../context/DialogContext';
import { useNotice } from '../../context/NoticeContext';
import { bedRows, type BedRow } from '../../lib/beds';
import { BED_LABEL } from '../../lib/constants';
import { time } from '../../lib/format';
import type { BedKind } from '../../types';
import { BookingDialog } from '../booking/BookingDialog';
import { JobDetailDialog } from '../jobs/JobDetailDialog';

/** มองปราดเดียวรู้ว่าจุดไหนว่าง จุดไหนเสร็จกี่โมง */
export function BedGrid() {
  const d = useDay();
  const list = bedRows(d), used = list.filter((b) => b.current);
  return (
    <>
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <Count n={list.length - used.length} label="ว่างตอนนี้" icon="event_available" className="bg-secondary-container border-shining-gold" />
        <Count n={used.length} label="กำลังใช้งาน" icon="person_check" className="bg-tertiary-container border-transparent" />
        <Count n={used.filter((b) => d.clock - b.current!.end_min >= -10).length} label="ใกล้เสร็จ / เกินเวลา" icon="timer" className="bg-surface-container-low border-outline-variant" /></div>
      {(Object.keys(BED_LABEL) as BedKind[]).map((kind) => {
        const beds = list.filter((b) => b.kind === kind), free = beds.filter((b) => !b.current).length;
        return beds.length > 0 && <section key={kind} className="flex flex-col gap-2"><div className="flex items-baseline justify-between gap-2"><h2 className="h2">{BED_LABEL[kind]}</h2><span className={`text-label-lg ${free ? 'text-tertiary' : 'text-error'}`}>{free ? `ว่าง ${free} จาก ${beds.length}` : 'เต็มทุกจุด'}</span></div><div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-3">{beds.map((b) => (b.current ? <BusyBed key={b.id} bed={b} /> : <FreeBed key={b.id} bed={b} />))}</div></section>;
      })}
    </>
  );
}

const Count = ({ n, label, icon, className }: { n: number; label: string; icon: string; className: string }) => (
  <div className={`rounded-lg border p-3 sm:p-4 flex items-center justify-between gap-2 ${className}`}><div><div className="text-label-sm sm:text-label-lg">{label}</div><div className="font-mono text-headline-md tabular-nums">{n}<span className="text-label-sm"> จุด</span></div></div><Icon name={icon} className="!text-[28px] max-sm:!hidden opacity-80" /></div>
);
const NextBooking = ({ bed: b }: { bed: BedRow }) => b.next && <span className="mt-auto pt-1 flex items-center gap-1 text-label-sm opacity-90"><Icon name="event" className="text-[15px]" /><span className="truncate">{b.current ? 'ต่อไป' : 'จอง'} {time(b.next.start_min)} {b.next.customer}</span></span>;

function FreeBed({ bed: b }: { bed: BedRow }) {
  const d = useDay();
  const { open } = useDialog();
  const { notify } = useNotice();
  const book = () => {
    if (d.closed) return notify('ปิดยอดวันนี้แล้ว\nรับลูกค้าเพิ่มไม่ได้ จนกว่าเจ้าของร้านจะเปิดยอด', 'warn');
    const service = d.services.find((s) => s.kind === (b.kind === 'spare' ? 'thai' : b.kind));
    if (!service) return notify(`ตอนนี้ไม่มีโปรแกรมที่ใช้ ${b.name} เปิดขายอยู่`, 'bad');
    open(<BookingDialog source="walkin" preset={{ bedId: b.id, serviceId: service.id }} />);
  };
  return (
    <button type="button" className="bedc free" onClick={book}><span className="flex justify-between items-center gap-1"><b className="text-title-md text-primary">{b.name}</b><Icon name="add_circle" className="text-secondary" /></span><span className="text-headline-md text-tertiary">ว่าง</span><span className="mut">{b.next ? `ว่างถึง ${time(b.next.start_min)}` : 'ว่างถึงปิดร้าน'}</span><NextBooking bed={b} /></button>
  );
}

function BusyBed({ bed: b }: { bed: BedRow }) {
  const { clock } = useDay();
  const { open } = useDialog();
  const j = b.current!, left = j.end_min - clock;
  const tone = left < 0 ? 'late' : left <= 10 ? 'next' : 'in';
  const done = Math.min(100, Math.max(4, (clock - j.start_min) / (j.end_min - j.start_min) * 100));
  return (
    <button type="button" className={`bedc ${tone}`} onClick={() => open(<JobDetailDialog job={j} />)}><span className="flex justify-between items-center gap-1"><b className="text-title-md">{b.name}</b>{j.health?.flag && <span className="inline-flex" title="มีข้อควรระวัง"><Icon name="warning" className={tone === 'in' ? 'text-[#FFC9C2]' : 'text-error'} /><span className="sr-only">มีข้อควรระวัง</span></span>}</span>
      <span className={`text-headline-md ${tone === 'late' ? 'text-error' : ''}`}>{left < 0 ? `เกิน ${-left} นาที` : `เสร็จ ${time(j.end_min)}`}</span>
      <span className={`h-1.5 rounded-full ${tone === 'in' ? 'bg-white/25' : 'bg-black/10'} overflow-hidden`}><span className={`block h-full rounded-full ${tone === 'late' ? 'bg-error' : 'bg-shining-gold'}`} style={{ width: `${done}%` }} /></span>
      <span className="text-label-sm truncate">{j.customer} • {j.therapist}</span><NextBooking bed={b} /></button>
  );
}
