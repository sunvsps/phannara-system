import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { LoadState } from '../../components/LoadState';
import { Modal } from '../../components/Modal';
import { Button, Empty } from '../../components/ui';
import { useDay } from '../../context/DayContext';
import { get } from '../../lib/api';
import { addDays, addMonths, baht, formatDate, monthYear, sum, time } from '../../lib/format';
import type { TherapistJobs } from '../../types';

/** งานและค่ามือของหมอนวดรายเดือน */
export function TherapistWorkDialog({ therapist: t }: { therapist: { id: string; name: string; nick: string } }) {
  const { today } = useDay();
  const [month, setMonth] = useState(() => addMonths(today, 0));
  const q = useQuery({ queryKey: ['therapist-jobs', t.id, month], queryFn: () => get<TherapistJobs>(`/therapists/${t.id}/jobs?from=${month}&to=${addDays(addMonths(month, 1), -1)}`), placeholderData: keepPreviousData });
  return (
    <Modal sub="งานและค่ามือ" title={`${t.name} (${t.nick})`}>
      <div className="flex items-center justify-between gap-2"><Button small icon="chevron_left" onClick={() => setMonth(addMonths(month, -1))}>เดือนก่อน</Button><b className="text-title-md">{monthYear(month, 'long')}</b><Button small icon="chevron_right" disabled={addMonths(month, 1) > today} onClick={() => setMonth(addMonths(month, 1))}>เดือนถัดไป</Button></div>
      {q.data ? <Work data={q.data} /> : <LoadState query={q} />}
    </Modal>
  );
}

function Work({ data: { jobs, paid } }: { data: TherapistJobs }) {
  const earned = sum(jobs, (j) => j.commission), owed = earned - paid;
  return (
    <>
      <div className="grid grid-cols-3 gap-2 text-center gold p-3"><div><div className="mut">งาน</div><b className="num">{jobs.length}</b></div><div><div className="mut">ค่ามือ</div><b className="num">{baht(earned)}</b></div><div><div className="mut">ค้างจ่าย</div><b className={`num ${owed > 0 ? 'text-error' : ''}`}>{baht(owed)}</b></div></div>
      <div className="card overflow-hidden">{jobs.length ? jobs.map((j, i) => (
        <div key={i}>{j.day !== jobs[i - 1]?.day && <h3 className="px-4 py-2 bg-surface-container text-label-lg">{formatDate(j.day, { weekday: 'short', day: 'numeric', month: 'short' })}</h3>}
          <div className="px-4 py-3 flex justify-between gap-3 border-b border-outline-variant"><div className="min-w-0"><div className="text-label-lg">{j.service_name} ({j.minutes} นาที)</div><div className="mut">{time(j.start_min)} • {j.customer} • {j.pay_method === 'course' ? 'ตัดคอร์ส' : `ลูกค้าจ่าย ${baht(j.net)}`}</div></div><div className="text-right"><div className="mut">ค่ามือ</div><b className="num">{baht(j.commission)}</b></div></div></div>)) : <Empty>เดือนนี้ยังไม่มีงาน</Empty>}</div>
    </>
  );
}
