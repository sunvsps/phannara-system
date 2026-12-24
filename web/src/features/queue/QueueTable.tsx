import { useEffect, useRef, type CSSProperties } from 'react';
import { Button, CourseTag, Icon, Pill } from '../../components/ui';
import { useDay } from '../../context/DayContext';
import { useDialog } from '../../context/DialogContext';
import { useAction } from '../../hooks/useAction';
import { api } from '../../lib/api';
import { baht, time } from '../../lib/format';
import { courseCovers, isToday, netOf, nextEnd, splitName, statusOf } from '../../lib/jobs';
import { byCheckIn, type QueueRow } from '../../lib/queue';
import type { Job } from '../../types';
import { JobDetailDialog } from '../jobs/JobDetailDialog';

// --n = จำนวนคอลัมน์งาน ตั้งที่กรอบตาราง ให้ทุกแถวกว้างเท่ากัน
const GRID = 'md:grid md:grid-cols-[230px_repeat(var(--n),minmax(216px,1fr))] lg:grid-cols-[250px_200px_repeat(var(--n),minmax(216px,1fr))]';
const FROZEN_NAME = 'md:sticky md:left-0 md:z-10 md:border-r border-outline-variant';
const FROZEN_STATUS = 'hidden lg:sticky lg:left-[250px] lg:z-10 border-r border-outline-variant';

/** ตารางคิว: ชื่อหมอกับสถานะอยู่กับที่ ช่องงานเลื่อนไปด้านข้างได้ ไม่จำกัดจำนวนงาน */
export function QueueTable({ rows }: { rows: QueueRow[] }) {
  const d = useDay();
  const scroller = useRef<HTMLDivElement>(null);
  const live = isToday(d) && !d.closed;
  const list = byCheckIn(rows).map(({ row, no }) => ({ row, no, waiting: live && !row.off && !row.jobs.some((j) => j.status === 'pend') }));
  const columns = Math.max(3, ...list.map((x) => x.row.jobs.length + Number(x.waiting)));
  // เปิดมาให้เห็นงานที่ยังไม่จบก่อน งานที่จบแล้วเลื่อนกลับไปดูได้
  const open = list.flatMap((x) => { const i = x.row.jobs.findIndex((j) => j.status !== 'paid'); return i < 0 ? [] : [i]; });
  const first = open.length ? Math.min(...open) : 0;
  useEffect(() => {
    const el = scroller.current, cell = el?.querySelector<HTMLElement>('[data-job]');
    if (el && cell) el.scrollLeft = first * cell.offsetWidth;
  }, [d.day, first]);
  return (
    <section className="card overflow-hidden" aria-label="ตารางคิวหมอนวด">
      <Legend />
      <div ref={scroller} tabIndex={0} role="group" aria-label="ตารางงาน เลื่อนไปด้านข้างได้" className="md:overflow-x-auto overscroll-x-contain">
        <div style={{ '--n': columns } as CSSProperties} className="md:min-w-[calc(230px+var(--n)*216px)] lg:min-w-[calc(450px+var(--n)*216px)]">
          <div className={`thead hidden ${GRID}`}><div className={`p-4 bg-primary ${FROZEN_NAME}`}>หมอนวด (ตามเวลา Check-in)</div><div className={`p-4 bg-primary lg:block ${FROZEN_STATUS}`}>สถานะปัจจุบัน</div>{Array.from({ length: columns }, (_, i) => <div key={i} data-job className="p-4">งานที่ {i + 1}</div>)}</div>
          <div className="rows">{list.map((x) => <TherapistRow key={x.row.therapist.id} {...x} />)}</div>
        </div>
      </div>
    </section>
  );
}

const Legend = () => (
  <ul aria-label="ความหมายของสี" className="flex flex-wrap gap-x-5 gap-y-2 p-3 px-4 text-label-sm text-on-surface">
    {[['in', 'กำลังนวด'], ['late', 'เกินเวลา'], ['pend', 'จองไว้ รอเช็คอิน'], ['paid', 'เสร็จและจ่ายแล้ว']].map(([tone, label]) => <li key={tone} className="flex items-center gap-2"><span aria-hidden="true" className={`jb ${tone} !w-6 !h-5 !p-0`} />{label}</li>)}
    <li className="flex items-center gap-1.5"><Icon name="warning" className="text-[18px] text-error" />มีข้อควรระวัง</li>
  </ul>
);

function TherapistRow({ row: r, no, waiting }: { row: QueueRow; no: number | null; waiting: boolean }) {
  const { therapist: t, jobs } = r;
  const tone = r.current ? 'bg-tertiary-container' : r.off ? 'bg-surface' : 'bg-surface-container-low';
  return (
    <article aria-label={t.name} className={`${GRID} ${r.off ? 'bg-surface' : 'bg-surface-container-low'}`}>
      <div className={`p-4 max-md:relative flex flex-col gap-1.5 ${FROZEN_NAME} ${tone} ${r.current ? 'shadow-[inset_5px_0_0_#384B3E]' : ''}`}>
        <span className={`absolute top-3 right-3 h-8 px-2.5 rounded-full ${r.off ? 'bg-surface-container-high text-on-surface-variant border-outline-variant' : 'bg-secondary text-on-secondary border-shining-gold'} border inline-flex items-center justify-center text-label-sm font-bold`}>{no ? `คิว ${no}` : '–'}</span>
        <h3 className="text-title-md text-primary pr-14">{t.name} ({t.nick}{t.gender === 'M' && ' • ชาย'})</h3><p className="mut">{t.arrived != null && `Check-in ${time(t.arrived)} • `}รับแล้ว {r.count} งาน</p>
        <div className="flex flex-wrap gap-1.5 items-center lg:hidden"><Attendance row={r} /></div></div>
      <div className={`p-4 lg:flex flex-col gap-1.5 items-start ${FROZEN_STATUS} ${tone}`}><Attendance row={r} /></div>
      <div className="max-md:p-4 max-md:grid sm:max-md:grid-cols-2 gap-2 items-start md:contents">
        {jobs.map((j) => <div key={j.id} className="md:p-1.5 min-w-0"><JobCard job={j} /></div>)}
        {waiting ? <div className="md:p-1.5"><div className="p-3 rounded border border-dashed border-outline-variant text-center mut">รอรับงานถัดไป (คิว {no})</div></div> : !jobs.length && <span className="p-4 text-on-surface-variant max-md:hidden">—</span>}</div>
    </article>
  );
}

/** สถานะหมอนวด และปุ่มลงเวลาเข้าออก */
function Attendance({ row: { therapist: t, current } }: { row: QueueRow }) {
  const d = useDay();
  const act = useAction();
  const next = nextEnd(d.jobs);
  if (current) {
    const late = isToday(d) ? d.clock - current.end_min : 0;
    return <><Pill tone="live">กำลังนวดอยู่ ถึง {time(current.end_min)}</Pill>{late > 0 ? <Pill tone="bad">เกินเวลา {late} นาที</Pill> : current.end_min === next && <Pill tone="next">จะเสร็จต่อไป ({time(next)})</Pill>}</>;
  }
  if (!isToday(d)) return <span className="mut">ดูตามคิวจอง</span>;
  const set = (action: 'arrive' | 'leave' | 'back') => act(() => api('PUT', '/attendance', { therapistId: t.id, action }), `${t.name} ${{ arrive: 'เข้างานแล้ว', leave: 'ออกงานแล้ว', back: 'กลับมาทำงานแล้ว' }[action]}`);
  if (t.left_at != null) return <><Pill tone="off">กลับแล้ว {time(t.left_at)}</Pill>{!d.closed && <Button small aria-label={`กลับมาทำงาน ${t.name}`} onClick={() => set('back')}>กลับมาทำงาน</Button>}</>;
  if (t.arrived == null) return <><Pill tone="off">ยังไม่มา</Pill>{!d.closed && <Button small variant="primary" icon="login" aria-label={`ลงเวลาถึงร้าน ${t.name}`} onClick={() => set('arrive')}>ลงเวลาถึงร้าน</Button>}</>;
  return <><Pill>ว่างพร้อมรับคิว</Pill>{!d.closed && <Button small aria-label={`ลงเวลากลับ ${t.name}`} onClick={() => set('leave')}>ลงเวลากลับ</Button>}</>;
}

function JobCard({ job: j }: { job: Job }) {
  const d = useDay();
  const { open } = useDialog();
  const active = j.status === 'in';
  const left = active && isToday(d) ? j.end_min - d.clock : null;
  const late = left != null && left < 0;
  const done = Math.min(100, Math.max(4, ((d.clock - j.start_min) / (j.end_min - j.start_min)) * 100));
  const status = !active ? (j.status === 'paid' ? 'เสร็จแล้ว' : statusOf(j)) : left == null ? 'กำลังนวด' : late ? `เกิน ${-left} นาที` : left === 0 ? 'ครบเวลาแล้ว' : `เหลือ ${left} นาที`;
  const courses = j.status === 'paid' ? [] : d.courses.filter((c) => c.customer_id === j.customer_id && courseCovers(c, j));
  // ทุกการ์ดมี 4 บรรทัดเท่ากัน ชื่อที่ยาวตัดท้าย ดูชื่อเต็มได้ในรายละเอียดงาน
  return (
    <button type="button" title={j.service_name} className={`jb relative overflow-hidden ${late ? 'late' : j.status}`} onClick={() => open(<JobDetailDialog job={j} />)}>
      <span className="flex items-center gap-1.5 w-full"><span className="flex items-center gap-1.5 min-w-0 flex-1">{active && <span className="live-dot" aria-hidden="true" />}<span className={`truncate ${active ? 'text-label-lg' : 'sub'}`}>{active && left != null && <><span className="sr-only">กำลังนวด</span>{' '}</>}{status}</span></span><span className="num price">{j.pay_method === 'course' ? 'คอร์ส' : baht(netOf(j))}</span></span>
      <span className="text-label-lg truncate w-full">{splitName(j.service_name).thai || j.service_name}</span>
      <span className="sub">{time(j.start_min)}–{time(j.end_min)} • {j.minutes} นาที</span>
      <span className="flex items-center gap-1 w-full"><span className="sub truncate flex-1">{j.customer}</span><CourseTag courses={courses} />{j.health?.flag && <span className="warn inline-flex" title="มีข้อควรระวัง"><Icon name="warning" className="text-[18px]" /><span className="sr-only">มีข้อควรระวัง</span></span>}</span>
      {left != null && <span aria-hidden="true" className={`absolute inset-x-0 bottom-0 h-1.5 ${late ? 'bg-black/10' : 'bg-white/25'}`}><span className={`block h-full ${late ? 'bg-error' : 'bg-shining-gold'}`} style={{ width: `${done}%` }} /></span>}
    </button>
  );
}
