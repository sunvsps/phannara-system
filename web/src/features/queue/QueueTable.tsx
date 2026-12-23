import { Button, Icon, Pill } from '../../components/ui';
import { useDay } from '../../context/DayContext';
import { useDialog } from '../../context/DialogContext';
import { useAction } from '../../hooks/useAction';
import { api } from '../../lib/api';
import { baht, time } from '../../lib/format';
import { isToday, netOf, nextEnd, statusOf } from '../../lib/jobs';
import type { QueueRow } from '../../lib/queue';
import type { Job } from '../../types';
import { JobDetailDialog } from '../jobs/JobDetailDialog';

const COLUMNS = 'md:grid-cols-[230px_1fr] lg:grid-cols-[250px_200px_1fr]';

export function QueueTable({ rows }: { rows: QueueRow[] }) {
  let no = 0;
  return (
    <section className="card overflow-hidden" aria-label="ตารางคิวหมอนวด">
      <div className={`thead hidden md:grid ${COLUMNS}`}><div className="p-4">หมอนวด (เรียงตามลำดับคิว)</div><div className="p-4 hidden lg:block">สถานะปัจจุบัน</div><div className="grid grid-cols-3"><div className="p-4">งานที่ 1</div><div className="p-4">งานที่ 2</div><div className="p-4">งานที่ 3 ขึ้นไป</div></div></div>
      <div className="rows">{rows.map((r) => <TherapistRow key={r.therapist.id} row={r} no={r.off ? null : ++no} />)}</div>
    </section>
  );
}

function TherapistRow({ row: r, no }: { row: QueueRow; no: number | null }) {
  const d = useDay();
  const { therapist: t, jobs } = r;
  const live = isToday(d) && !d.closed;
  const waiting = jobs.length < 3 && !r.off && live && !jobs.some((j) => j.status === 'pend');
  return (
    <article className={`grid ${COLUMNS} ${r.current?.end_min === nextEnd(d.jobs) ? 'bg-secondary-container/40' : r.off ? '' : 'bg-surface-container-low'}`}>
      <div className="p-4 relative flex flex-col gap-1.5 md:row-start-1 md:border-r border-outline-variant">
        <span className={`absolute top-3 right-3 w-8 h-8 rounded-full ${r.off ? 'bg-surface-container-high text-on-surface-variant border-outline-variant' : 'bg-secondary text-on-secondary border-shining-gold'} border inline-flex items-center justify-center num font-bold`}>{no ?? '–'}</span>
        <h3 className="text-title-md text-primary pr-10">{t.name} ({t.nick}{t.gender === 'M' && ' • ชาย'})</h3><p className="mut">{t.arrived != null && `Check-in ${time(t.arrived)} • `}รับแล้ว {r.count} งาน</p>
        <div className="flex flex-wrap gap-1.5 items-center lg:hidden"><Attendance row={r} /></div></div>
      <div className="p-4 hidden lg:flex flex-col gap-1.5 items-start border-r border-outline-variant"><Attendance row={r} /></div>
      <div className="p-2 max-md:pt-0 max-md:px-4 max-md:pb-4 grid sm:grid-cols-3 gap-2 items-start content-start">
        {jobs.slice(0, 2).map((j) => <JobCard key={j.id} job={j} />)}
        {jobs.length > 2 && <div className="grid gap-2">{jobs.slice(2).map((j) => <JobCard key={j.id} job={j} />)}</div>}
        {waiting ? <div className="p-3 rounded border border-dashed border-outline-variant text-center mut self-start">รอรับงานถัดไป (คิว {no})</div> : !jobs.length && <span className="p-2 text-on-surface-variant max-md:hidden">—</span>}</div>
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
    return <><Pill tone="in">กำลังนวดอยู่ ถึง {time(current.end_min)}</Pill>{late > 0 ? <Pill tone="bad">เกินเวลา {late} นาที</Pill> : current.end_min === next && <Pill tone="next">จะเสร็จต่อไป ({time(next)})</Pill>}</>;
  }
  if (!isToday(d)) return <span className="mut">ดูตามคิวจอง</span>;
  const set = (action: 'arrive' | 'leave' | 'back') => act(() => api('PUT', '/attendance', { therapistId: t.id, action }), `บันทึกเวลา ${t.name} แล้ว`);
  if (t.left_at != null) return <><Pill tone="off">กลับแล้ว {time(t.left_at)}</Pill>{!d.closed && <Button small onClick={() => set('back')}>กลับมาทำงาน</Button>}</>;
  if (t.arrived == null) return <><Pill tone="off">ยังไม่มา</Pill>{!d.closed && <Button small variant="primary" icon="login" onClick={() => set('arrive')}>ลงเวลาถึงร้าน</Button>}</>;
  return <><Pill>ว่างพร้อมรับคิว</Pill>{!d.closed && <Button small onClick={() => set('leave')}>ลงเวลากลับ</Button>}</>;
}

function JobCard({ job: j }: { job: Job }) {
  const { open } = useDialog();
  const next = nextEnd(useDay().jobs);
  return (
    <button type="button" className={`jb ${j.status === 'in' && j.end_min === next ? 'next' : j.status}`} onClick={() => open(<JobDetailDialog job={j} />)}>
      <span className="flex items-start justify-between gap-1"><span className="text-label-lg text-primary">{j.service_name} ({j.minutes}m)</span><span className="num text-secondary">{j.pay_method === 'course' ? 'คอร์ส' : baht(netOf(j))}</span></span>
      <span className="mut">{time(j.start_min)}–{time(j.end_min)} • {j.status === 'paid' ? 'นวดเสร็จแล้ว' : statusOf(j)}</span><span className="mut truncate">{j.customer}</span>
      {j.health?.flag && <span className="flex items-center gap-1 text-label-sm text-error font-semibold"><Icon name="warning" className="text-[14px]" />มีข้อควรระวัง</span>}
    </button>
  );
}
