import { Button, Heading, Pill } from '../../components/ui';
import { useDay } from '../../context/DayContext';
import { useDialog } from '../../context/DialogContext';
import { METHOD_LABEL } from '../../lib/constants';
import { baht, dayMonth, sum } from '../../lib/format';
import { isToday } from '../../lib/jobs';
import type { Accounts, Commission } from '../../types';
import { DeleteEntryDialog } from './ExpenseDialog';
import { PayoutDialog } from './PayoutDialog';
import { TherapistWorkDialog } from './TherapistWorkDialog';

interface Props { accounts: Accounts; when: string; editable: boolean }

/** ค่ามือรายคนของวัน ยอดค้างจากวันก่อน และที่จ่ายไปแล้ว */
export function CommissionList({ accounts: a, when, editable }: Props) {
  const d = useDay();
  const { open } = useDialog();
  const list = a.therapists.filter((t) => t.jobs || t.owed || d.therapists.some((x) => x.id === t.id));
  return (
    <section className="card overflow-hidden">
      <div className="p-4"><Heading icon="diversity_3" title={`ค่ามือรายคน ${when}`} sub="กดชื่อเพื่อดูว่ามาจากงานไหน • งานตัดคอร์สมีค่ามือแม้ไม่ได้รับเงินวันนั้น" /></div>
      {editable && isToday(d) && a.backlog.length > 0 && <div className="p-4 border-t border-outline-variant bg-secondary-container/60 flex flex-col gap-2"><b className="text-label-lg">ค้างจากวันก่อน {baht(sum(a.backlog, (x) => x.owed))}</b>
        {a.backlog.slice(0, 12).map((x) => <div key={`${x.id}-${x.day}`} className="flex items-center justify-between gap-2"><span>{x.name} <span className="mut">งานวันที่ {dayMonth(x.day)}</span></span><span className="flex items-center gap-2"><b className="num">{baht(x.owed)}</b><Button variant="gold" small aria-label={`จ่าย ${x.name} งานวันที่ ${dayMonth(x.day)}`} onClick={() => open(<PayoutDialog therapist={x} day={a.day} forDay={x.day} />)}>จ่าย</Button></span></div>)}
        {a.backlog.length > 12 && <span className="mut">และอีก {a.backlog.length - 12} รายการ</span>}</div>}
      <div className="rows border-t border-outline-variant">{list.map((t) => (
        <div key={t.id} className="p-4 flex items-center justify-between gap-3"><button type="button" className="text-left min-h-[44px]" onClick={() => open(<TherapistWorkDialog therapist={t} />)}><span className="block text-title-md text-primary underline decoration-outline-variant underline-offset-4">{t.name}</span><span className="mut">{t.jobs} งาน • ค่ามือ {baht(t.earned)}</span></button><Owed therapist={t} accounts={a} editable={editable} /></div>))}</div>
      {a.payouts.length > 0 && <div className="p-4 border-t border-outline-variant bg-surface-container-low"><b className="text-label-lg">จ่ายไปแล้ว</b>{a.payouts.map((p) => (
        <div key={p.id} className="flex items-center justify-between gap-2 py-1"><span>{p.therapist} <span className="mut">{METHOD_LABEL[p.method]}{p.for_day && ` • งานวันที่ ${dayMonth(p.for_day)}`}</span></span><span className="flex items-center gap-2"><b className="num">{baht(p.amount)}</b>{editable && <Button small aria-label={`ลบค่ามือ ${p.therapist}`} onClick={() => open(<DeleteEntryDialog kind="payouts" id={p.id} label={`ค่ามือ ${p.therapist}`} amount={p.amount} />)}>ลบ</Button>}</span></div>))}</div>}
    </section>
  );
}

function Owed({ therapist: t, accounts: a, editable }: { therapist: Commission; accounts: Accounts; editable: boolean }) {
  const { open } = useDialog();
  if (t.owed <= 0) return t.earned ? <Pill tone="in">จ่ายครบ</Pill> : <span className="mut">ยังไม่มีงาน</span>;
  return (
    <div className="flex items-center gap-3"><div className="text-right"><div className="mut">ค้างจ่าย</div><b className="num">{baht(t.owed)}</b></div>
      {editable ? <Button variant="gold" aria-label={`จ่าย ${t.name}`} onClick={() => open(<PayoutDialog therapist={t} day={a.day} />)}>จ่าย</Button> : a.closing && <span className="mut">จ่ายได้ในหน้าของวันนี้</span>}</div>
  );
}
