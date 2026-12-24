import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { DayPicker } from '../../../components/DayPicker';
import { LoadState } from '../../../components/LoadState';
import { Button, Empty, Heading, Icon } from '../../../components/ui';
import { useDay } from '../../../context/DayContext';
import { useDialog } from '../../../context/DialogContext';
import { CancelJobDialog } from '../../../features/jobs/JobDetailDialog';
import { JobMainButton } from '../../../features/jobs/JobActions';
import { NoteCounter, Reconcile } from '../../../features/money/CashCount';
import { ReopenDayDialog } from '../../../features/money/CloseDialogs';
import { CloseStatus } from '../../../features/money/CloseStatus';
import { useClosingDraft } from '../../../features/money/ClosingDraft';
import { CommissionList } from '../../../features/money/CommissionList';
import { ExpenseList } from '../../../features/money/ExpenseList';
import { useAccountDay } from '../../../hooks/useAccountDay';
import { useAccounts } from '../../../hooks/useAccounts';
import { countSummary, profitOf } from '../../../lib/accounts';
import { baht, time } from '../../../lib/format';
import { statusOf } from '../../../lib/jobs';
import type { Accounts } from '../../../types';

const STEPS = ['เก็บเงินให้ครบ', 'เช็ครายจ่าย', 'จ่ายค่ามือ', 'นับเงิน'];

export default function ClosingPage() {
  const q = useAccounts();
  const { day } = useDay();
  // รอข้อมูลของวันที่เลือกจริงก่อน ขั้นเริ่มต้นจะได้ถูกต้อง
  return <><div className="gold p-3"><DayPicker /></div>{q.data?.day === day ? <Closing key={day} accounts={q.data} /> : <LoadState query={q} />}</>;
}

function Closing({ accounts: a }: { accounts: Accounts }) {
  const state = useAccountDay(a);
  if (a.closing) return <ClosedSummary accounts={a} when={state.when} />;
  if (state.future) return <Empty>ยังไม่ถึงวันนี้ จึงยังปิดยอดไม่ได้</Empty>;
  return <Wizard accounts={a} />;
}

function ClosedSummary({ accounts: a, when }: { accounts: Accounts; when: string }) {
  const { open } = useDialog();
  const profit = profitOf(a);
  return (
    <>
      <CloseStatus accounts={a} when={when} />
      <section className="rounded-lg border border-shining-gold bg-primary text-on-primary p-6 text-center flex flex-col items-center gap-2"><Icon name="task_alt" className="text-shining-gold !text-[40px]" /><span className="text-title-md">{profit < 0 ? 'ขาดทุน' : 'ร้านเหลือจริง'}{when}</span><b className="font-mono tabular-nums text-[40px] leading-tight">{baht(profit)}</b><Button icon="lock_open" onClick={() => open(<ReopenDayDialog accounts={a} />)}>เปิดยอดเพื่อแก้</Button></section>
      <div className="grid lg:grid-cols-2 gap-4 items-start"><div className="flex flex-col gap-4"><CommissionList accounts={a} when={when} editable={false} /><ExpenseList accounts={a} when={when} editable={false} /></div><Reconcile accounts={a} when={when} editable={false} /></div>
    </>
  );
}

/** ปิดยอดทีละขั้น ขั้นที่อยู่เก็บใน URL (?step=1–4) */
function Wizard({ accounts: a }: { accounts: Accounts }) {
  const { d, today, when } = useAccountDay(a);
  const draft = useClosingDraft(a.day);
  const [params, setParams] = useSearchParams();
  const done = [!d.jobs.some((j) => j.status !== 'paid'), draft.billsChecked, !a.therapists.some((t) => t.owed > 0) && !(today && a.backlog.length), !countSummary(a, draft.counts).missing.length];
  const [first] = useState(() => Math.max(0, done.indexOf(false))); // เริ่มที่ขั้นแรกที่ยังไม่เสร็จ
  const asked = Number(params.get('step'));
  const step = asked >= 1 && asked <= STEPS.length ? asked - 1 : first;
  const go = (i: number) => setParams((p) => { p.set('step', String(i + 1)); return p; }, { replace: true });
  const profit = profitOf(a);
  return (
    <>
      <div className="grid grid-cols-4 gap-2" role="group" aria-label="ขั้นตอนปิดยอด">{STEPS.map((name, i) => <button key={name} type="button" onClick={() => go(i)} aria-current={i === step ? 'step' : undefined} className="text-left min-h-[52px] flex flex-col justify-start"><span className={`block w-full h-2 rounded-full mb-1.5 ${done[i] ? 'bg-[#137C52]' : i === step ? 'bg-shining-gold' : 'bg-surface-container-high'}`} /><span className={`text-label-lg leading-tight ${i === step ? 'text-primary font-bold' : 'text-on-surface-variant'}`}>{i + 1}. {name}{done[i] && ' ✓'}</span></button>)}</div>
      {step === 0 && <UnpaidJobs revenue={a.revenue} />}
      {step === 1 && <><ExpenseList accounts={a} when={when} editable /><div><Button icon={done[1] ? 'check_circle' : 'radio_button_unchecked'} variant={done[1] ? 'gold' : 'plain'} className="max-sm:w-full" onClick={() => draft.save({ billsChecked: !done[1] })}>{done[1] ? 'เช็คบิลครบแล้ว' : 'กดเมื่อเช็คบิลครบ'}</Button></div></>}
      {step === 2 && <CommissionList accounts={a} when={when} editable />}
      {step === 3 && <div className="grid lg:grid-cols-2 gap-4 items-start"><NoteCounter day={a.day} /><Reconcile accounts={a} when={when} editable /></div>}
      <div className="flex justify-between gap-2"><Button icon="chevron_left" disabled={!step} onClick={() => go(step - 1)}>ย้อนกลับ</Button>{step < 3 && <Button variant={done[step] ? 'primary' : 'plain'} onClick={() => go(step + 1)}>{done[step] ? `ต่อไป: ${STEPS[step + 1]}` : 'ไว้ก่อน ไปขั้นถัดไป'}</Button>}</div>
      <section className="gold p-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-1"><span className="mut">ตัวเลขถึงตอนนี้</span><span>เงินเข้า <b className="num">{baht(a.revenue)}</b></span><span>ค่ามือ <b className="num">{baht(a.commission)}</b></span><span>รายจ่าย <b className="num">{baht(a.expense)}</b></span><span>{profit < 0 ? 'ขาดทุน' : 'ร้านเหลือ'} <b className="num">{baht(profit)}</b></span></section>
    </>
  );
}

function UnpaidJobs({ revenue }: { revenue: number }) {
  const { open } = useDialog();
  const jobs = useDay().jobs.filter((j) => j.status !== 'paid');
  return (
    <section className="card overflow-hidden"><div className="p-4"><Heading icon="payments" title="งานที่ยังไม่ได้เก็บเงิน" sub="เก็บเงิน หรือกดไม่มา จนไม่เหลืองานค้าง" /></div>
      <div className="rows border-t border-outline-variant">{jobs.length ? jobs.map((j) => <div key={j.id} className="p-4 flex flex-wrap items-center justify-between gap-3"><span className="min-w-0"><b className="text-title-md">{j.customer}</b> <span className="num">{baht(j.price)}</span><br /><span className="mut">{time(j.start_min)} • {j.service_name} • {j.therapist} • {statusOf(j)}</span></span><span className="flex gap-2"><Button aria-label={`${j.status === 'in' ? 'ยกเลิก' : 'ไม่มา'} ${j.customer}`} onClick={() => open(<CancelJobDialog job={j} />)}>{j.status === 'in' ? 'ยกเลิก' : 'ไม่มา'}</Button><JobMainButton job={j} /></span></div>)
        : <p className="p-6 text-title-md text-tertiary flex items-center gap-1.5"><Icon name="check_circle" />เก็บครบทุกงานแล้ว รวม {baht(revenue)}</p>}</div></section>
  );
}
