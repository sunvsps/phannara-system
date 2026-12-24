import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LoadState } from '../../components/LoadState';
import { Button, Empty, Heading, Pill } from '../../components/ui';
import { useDay } from '../../context/DayContext';
import { useDialog } from '../../context/DialogContext';
import { get } from '../../lib/api';
import { addMonths, duration, formatDate, monthYear, sum, time } from '../../lib/format';
import type { Attendance, PunchRow } from '../../types';
import { TimeDialog } from './TimeDialog';

const SHORT = 12; // รายการล่าสุดที่แสดงก่อนกดดูทั้งหมด
const worked = (r: PunchRow) => (r.left_at == null ? 0 : r.left_at - r.arrived);

/** สรุปวันและชั่วโมงทำงานทั้งเดือน เฉพาะเจ้าของร้าน */
export function MonthTimes() {
  const { today } = useDay();
  const { open } = useDialog();
  const [params, setParams] = useSearchParams();
  const put = (key: 'month' | 'who', value: string | null) => setParams((p) => { if (value) p.set(key, value); else p.delete(key); return p; }, { replace: true });
  const thisMonth = today.slice(0, 7), asked = params.get('month') ?? '';
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) && asked < thisMonth ? asked : thisMonth;
  const [all, setAll] = useState(false);
  const q = useQuery({ queryKey: ['attendance', month], queryFn: () => get<Attendance>(`/attendance?month=${month}`) });
  const go = (n: number) => { const to = addMonths(`${month}-01`, n).slice(0, 7); put('month', to === thisMonth ? null : to); };
  const forgot = (r: PunchRow) => r.left_at == null && r.day < today;
  const body = (data: Attendance) => {
    // รวมคนที่พักงานไปแล้วแต่เดือนนั้นยังมาทำงาน
    const people = [...new Map([...data.therapists.map((t) => [t.id, t] as const), ...data.rows.map((r) => [r.therapist_id, { id: r.therapist_id, name: r.name, nick: r.nick }] as const)]).values()];
    const who = people.find((t) => t.id === params.get('who'))?.id ?? null;
    const rows = data.rows.filter((r) => who == null || r.therapist_id === who);
    return (
      <>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">{people.map((t) => {
          const mine = data.rows.filter((r) => r.therapist_id === t.id), missing = mine.filter(forgot).length, auto = mine.filter((r) => r.auto_left).length;
          return (
            <button key={t.id} type="button" aria-pressed={who === t.id} onClick={() => put('who', who === t.id ? null : t.id)} className={`card p-4 text-left flex flex-col gap-1 ${who === t.id ? '!border-shining-gold ring-2 ring-shining-gold' : ''}`}>
              <b className="text-title-md text-primary">{t.name} ({t.nick})</b><span className="text-body-md">มา <b className="num">{mine.length}</b> วัน • รวม <b>{duration(sum(mine, worked))}</b></span>{missing > 0 && <Pill tone="bad">ลืมตอกออก {missing} วัน</Pill>}{auto > 0 && <Pill tone="bad">ลืมตอกออก {auto} วัน ระบบตอกให้แล้ว</Pill>}
            </button>);
        })}</div>
        <section className="card overflow-hidden" aria-label="เวลาเข้าออกงานรายวัน">
          <div className="thead p-3 px-4">{who == null ? 'ทุกคน' : people.find((t) => t.id === who)?.name} • {monthYear(`${month}-01`, 'long')}</div>
          {rows.length ? <div className="rows">{(all ? rows : rows.slice(0, SHORT)).map((r) => (
            <div key={`${r.day}-${r.therapist_id}`} className="p-3 px-4 grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[150px_minmax(0,1fr)_220px_140px_auto] gap-x-4 gap-y-1 items-center">
              <span className="text-label-lg">{formatDate(r.day, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
              <span className="max-md:col-start-1">{r.name} ({r.nick})</span>
              <span className="max-md:col-start-1 num">{time(r.arrived)} – {r.left_at != null ? time(r.left_at) : forgot(r) ? <b className="text-error font-body">ลืมตอกออก</b> : <span className="font-body">ยังทำงานอยู่</span>}</span>
              <span className="max-md:col-start-1 mut">{r.left_at != null && duration(worked(r))}{r.auto_left && <b className="block text-error">ระบบตอกออกให้</b>}</span>
              <Button small icon="edit" className="max-md:col-start-2 max-md:row-start-1 max-md:row-span-4" aria-label={`แก้เวลา ${r.name} ${r.day}`} onClick={() => open(<TimeDialog row={r} therapists={data.therapists} />)}>แก้</Button>
            </div>))}</div> : <Empty>เดือนนี้ยังไม่มีการตอกบัตร</Empty>}
          {!all && rows.length > SHORT && <div className="p-3 border-t border-outline-variant text-center"><Button icon="expand_more" onClick={() => setAll(true)}>ดูทั้งหมด {rows.length} รายการ</Button></div>}
        </section>
      </>
    );
  };
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3"><Heading icon="calendar_month" title="สรุปเวลาทำงานรายเดือน" sub="กดที่ชื่อเพื่อดูเฉพาะคนนั้น" />
        <div className="flex flex-wrap items-center gap-1.5"><Button icon="chevron_left" className="!px-2.5" aria-label="เดือนก่อนหน้า" onClick={() => go(-1)} /><b className="px-3 min-w-[130px] text-center">{monthYear(`${month}-01`, 'long')}</b><Button icon="chevron_right" className="!px-2.5" aria-label="เดือนถัดไป" disabled={month === thisMonth} onClick={() => go(1)} />{q.data && <Button icon="add" onClick={() => open(<TimeDialog therapists={q.data.therapists} />)}>เพิ่มเวลา</Button>}</div></div>
      {q.data ? body(q.data) : <LoadState query={q} />}
    </>
  );
}
