import type { ReactNode } from 'react';
import { DayPicker } from '../../../components/DayPicker';
import { LoadState } from '../../../components/LoadState';
import { Button, Heading, Icon } from '../../../components/ui';
import { useDialog } from '../../../context/DialogContext';
import { CloseStatus } from '../../../features/money/CloseStatus';
import { DayLedger } from '../../../features/money/DayLedger';
import { ExpenseDialog } from '../../../features/money/ExpenseDialog';
import { PastJobDialog } from '../../../features/money/PastJobDialog';
import { ReceiveDialog } from '../../../features/money/ReceiveDialog';
import { useAccountDay } from '../../../hooks/useAccountDay';
import { useAccountLinks } from '../../../hooks/useAccountLinks';
import { useAccounts } from '../../../hooks/useAccounts';
import { profitOf } from '../../../lib/accounts';
import { baht, dayMonth, sum } from '../../../lib/format';
import type { Accounts } from '../../../types';

export default function TodayPage() {
  const q = useAccounts();
  return q.data ? <Today accounts={q.data} /> : <LoadState query={q} />;
}

function Today({ accounts: a }: { accounts: Accounts }) {
  const { when, editable } = useAccountDay(a);
  const { open } = useDialog();
  return (
    <>
      <div className="gold p-3"><DayPicker /></div>
      <CloseStatus accounts={a} when={when} />
      <div className="grid lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-5 flex flex-col gap-4">
          <ProfitCard accounts={a} when={when.trim()} />
          {editable && <div className="grid grid-cols-2 gap-2">
            <Button icon="add" className="!bg-shining-gold !text-on-primary-container !border-shining-gold !min-h-[60px] !text-[18px]" onClick={() => open(<ReceiveDialog />)}>รับเงิน</Button>
            <Button icon="remove" variant="primary" className="!min-h-[60px] !text-[18px]" onClick={() => open(<ExpenseDialog day={a.day} />)}>จ่ายเงิน</Button>
            <Button icon="history" className="col-span-2" onClick={() => open(<PastJobDialog />)}>ลงงานย้อนหลัง</Button></div>}
          {editable && <OwnerTodo accounts={a} when={when} />}
        </div>
        <DayLedger accounts={a} when={when} editable={editable} />
      </div>
    </>
  );
}

function ProfitCard({ accounts: a, when }: { accounts: Accounts; when: string }) {
  const profit = profitOf(a);
  const box = (label: string, amount: number, ...notes: string[]) => <div className="rounded bg-white/10 p-3"><span className="text-label-lg">{label}</span><b className="block font-mono tabular-nums text-headline-sm">{baht(amount)}</b>{notes.filter(Boolean).map((n) => <span key={n} className="block text-label-sm text-on-primary/85">{n}</span>)}</div>;
  return (
    <section className="rounded-lg border border-shining-gold bg-primary text-on-primary p-5 flex flex-col gap-1"><span className="text-title-md">{when} {profit < 0 ? 'ร้านขาดทุน' : 'ร้านเหลือจริง'}</span><b data-testid="profit" className={`font-mono tabular-nums text-[44px] leading-tight ${profit < 0 ? 'text-[#FFB4A9]' : ''}`}>{baht(profit)}</b>
      <div className="grid grid-cols-2 gap-2 mt-2">{box('เงินเข้า', a.revenue, `${a.paidCount} งาน`, a.courseRevenue ? `รวมขายคอร์ส ${baht(a.courseRevenue)}` : '')}{box('เงินออก', a.commission + a.expense, `ค่ามือ ${baht(a.commission)}`, `รายจ่าย ${baht(a.expense)}`)}</div></section>
  );
}

/** เรื่องที่เจ้าของร้านต้องทำให้จบวัน */
function OwnerTodo({ accounts: a, when }: { accounts: Accounts; when: string }) {
  const { d, today } = useAccountDay(a);
  const { open } = useDialog();
  const { toDay, toClose } = useAccountLinks();
  const day = today ? null : a.day;
  const live = d.jobs.filter((j) => j.status === 'in'), owed = a.therapists.filter((t) => t.owed > 0), old = today ? sum(a.backlog, (x) => x.owed) : 0;
  const item = (icon: string, title: string, sub: string, action: string, run: () => void, primary = true) => ({ icon, title, sub, button: <Button variant={primary ? 'primary' : 'plain'} onClick={run}>{action}</Button> as ReactNode });
  const list = [
    ...(live.length ? [item('payments', `รอเก็บเงิน ${live.length} งาน`, `รวม ${baht(sum(live, (j) => j.price))}`, 'เก็บ', () => open(<ReceiveDialog />))] : []),
    ...(old > 0 ? [item('history', 'ค่ามือค้างจากวันก่อน', `รวม ${baht(old)}`, 'จ่าย', () => toClose(day, 3))] : []),
    ...(owed.length ? [item('diversity_3', `ค่ามือค้างจ่าย ${owed.length} คน`, `รวม ${baht(sum(owed, (t) => t.owed))}`, 'จ่าย', () => toClose(day, 3))] : []),
    item('lock_clock', `ยังไม่ได้ปิดยอด${when}`, 'ทำทีละขั้น 4 ขั้น', 'ปิดยอด', () => toClose(day)),
    ...(today ? a.unclosed.slice(-3) : []).map((x) => item('warning', `วันที่ ${dayMonth(x)} ยังไม่ได้ปิดยอด`, 'แตะเพื่อไปดูวันนั้น', 'ไปดู', () => toDay(x), false)),
  ];
  return (
    <section className="gold overflow-hidden"><div className="p-4 pb-3"><Heading icon="notifications_active" title={`ต้องทำ ${list.length} เรื่อง`} /></div>
      <div className="rows border-t border-outline-variant">{list.map((x) => <div key={x.title} className="p-3 px-4 flex items-center gap-3"><Icon name={x.icon} className="text-secondary" /><span className="flex-1 min-w-0"><b>{x.title}</b><br /><span className="mut">{x.sub}</span></span>{x.button}</div>)}</div></section>
  );
}
