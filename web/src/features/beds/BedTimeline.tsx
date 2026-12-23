import { Pill } from '../../components/ui';
import { useDay } from '../../context/DayContext';
import { useDialog } from '../../context/DialogContext';
import { bedRows } from '../../lib/beds';
import { CLOSE, OPEN, STATUS_LABEL } from '../../lib/constants';
import { time } from '../../lib/format';
import { isToday } from '../../lib/jobs';
import { JobDetailDialog } from '../jobs/JobDetailDialog';

const HOURS = (CLOSE - OPEN) / 60;
const at = (m: number) => (m - OPEN) / (CLOSE - OPEN) * 100;
const TONE = { in: 'bg-tertiary text-white border-tertiary', pend: 'bg-primary-container border-outline border-dashed', paid: 'bg-surface-container-high border-outline-variant text-on-surface-variant' };

/** ตารางเตียงทั้งวัน แนวนอนเป็นเวลา */
export function BedTimeline() {
  const d = useDay();
  const { open } = useDialog();
  const label = 'sticky left-0 z-[3] w-[112px] sm:w-[140px] shrink-0 p-3';
  return (
    <>
      <section className="card overflow-x-auto" tabIndex={0} aria-label="ตารางเตียงทั้งวัน เลื่อนซ้ายขวาได้"><div className="min-w-[1000px]">
        <div className="flex thead !text-label-sm"><div className={`${label} bg-primary`}>จุดบริการ</div><div className="relative flex-1 h-11">{Array.from({ length: HOURS }, (_, i) => <span key={i} className="absolute top-3 num !text-[12px] pl-1" style={{ left: `${i * 100 / HOURS}%` }}>{time(OPEN + i * 60)}</span>)}</div></div>
        <div className="rows">{bedRows(d).map((b) => <div key={b.id} className="flex"><div className={`${label} bg-surface-container-low border-r border-outline-variant text-label-lg text-primary`}>{b.name}</div>
          <div className="relative flex-1 h-[60px]">{Array.from({ length: HOURS - 1 }, (_, i) => <i key={i} className="absolute inset-y-0 border-l border-outline-variant/60" style={{ left: `${(i + 1) * 100 / HOURS}%` }} />)}
            {b.jobs.map((j) => <button key={j.id} type="button" onClick={() => open(<JobDetailDialog job={j} />)} aria-label={`${j.customer} ${time(j.start_min)} ${STATUS_LABEL[j.status]}`} className={`absolute inset-y-1.5 rounded-sm border px-1.5 text-left text-label-sm overflow-hidden ${TONE[j.status]}`} style={{ left: `${at(j.start_min)}%`, width: `${Math.max(1.5, at(j.end_min) - at(j.start_min))}%` }}><span className="block truncate font-semibold">{j.customer}</span><span className="block truncate">{time(j.start_min)} {j.therapist}</span></button>)}
            {isToday(d) && d.clock >= OPEN && d.clock <= CLOSE && <i className="absolute inset-y-0 z-[2] border-l-2 border-error pointer-events-none" style={{ left: `${at(d.clock)}%` }} />}</div></div>)}</div>
      </div></section>
      <div className="flex flex-wrap gap-2"><Pill tone="pend">จองไว้</Pill><Pill tone="in">กำลังนวดอยู่</Pill><Pill tone="off">เสร็จแล้ว</Pill><span className="mut self-center">เส้นแดงคือเวลาตอนนี้ เลื่อนตารางไปด้านข้างได้</span></div>
    </>
  );
}
