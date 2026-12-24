import { TherapistFace } from '../../components/Therapist';
import { Button, KeyValue, Pill } from '../../components/ui';
import { useDay } from '../../context/DayContext';
import { useAction } from '../../hooks/useAction';
import { api } from '../../lib/api';
import { duration, time } from '../../lib/format';
import type { Therapist } from '../../types';

/** บัตรของหมอนวดหนึ่งคน ปุ่มใหญ่ปุ่มเดียวตามสถานะตอนนี้ */
export function PunchCard({ therapist: t }: { therapist: Therapist }) {
  const d = useDay();
  const act = useAction();
  const jobs = d.jobs.filter((j) => j.therapist_id === t.id);
  const current = jobs.find((j) => j.status === 'in'), open = jobs.filter((j) => j.status !== 'paid').length;
  const inside = t.arrived != null && t.left_at == null;
  const punch = (action: 'arrive' | 'leave' | 'back' | 'undo', done: string) => act(() => api('PUT', '/attendance', { therapistId: t.id, action }), `${t.name} ${done}`);
  return (
    <article aria-label={t.name} className={`card p-4 flex flex-col gap-4 ${inside ? '!border-2 !border-tertiary' : ''}`}>
      <div className="flex items-center gap-4">
        <TherapistFace therapist={t} className="w-20 h-20 shrink-0 rounded-full border-2 border-shining-gold" />
        <div className="min-w-0 flex flex-col gap-1.5"><h3 className="text-title-lg text-primary">{t.name} ({t.nick})</h3>
          {current ? <Pill tone="live">กำลังนวดอยู่ ถึง {time(current.end_min)}</Pill> : inside ? <Pill tone="in">อยู่ที่ร้าน</Pill> : <Pill tone="off">{t.arrived == null ? 'ยังไม่เข้างาน' : 'ออกงานแล้ว'}</Pill>}</div>
      </div>
      <div className="grid grid-cols-3 gap-2 rounded border border-outline-variant bg-surface p-3">
        <KeyValue label="เข้า"><b className="num text-title-md">{t.arrived == null ? '–' : time(t.arrived)}</b></KeyValue>
        <KeyValue label="ออก"><b className="num text-title-md">{t.left_at == null ? '–' : time(t.left_at)}</b></KeyValue>
        <KeyValue label="รวมเวลา"><b>{t.arrived == null ? '–' : duration(Math.max(0, (t.left_at ?? d.clock) - t.arrived))}</b></KeyValue>
      </div>
      <div className="mt-auto flex flex-col gap-2">
        {t.arrived == null && <Button variant="primary" icon="login" className="!min-h-[60px] !text-title-md" disabled={d.closed} onClick={() => punch('arrive', 'เข้างานแล้ว')}>ตอกเข้างาน</Button>}
        {inside && <Button variant="gold" icon="logout" className="!min-h-[60px] !text-title-md" disabled={open > 0} onClick={() => punch('leave', 'ออกงานแล้ว')}>ตอกออกงาน</Button>}
        {t.left_at != null && <Button icon="undo" className="!min-h-[60px] !text-title-md" onClick={() => punch('back', 'กลับมาทำงานแล้ว')}>กลับมาทำงานต่อ</Button>}
        {inside && open > 0 && <p className="mut text-center">ยังมีคิวค้าง {open} งาน ตอกออกได้เมื่อคิวจบ</p>}
        {inside && !jobs.some((j) => j.status !== 'pend') && !d.closed && <button type="button" className="min-h-[44px] text-label-lg text-secondary underline" onClick={() => punch('undo', 'ยกเลิกเวลาเข้างานแล้ว')}>ตอกผิดคน ยกเลิก</button>}
      </div>
    </article>
  );
}
