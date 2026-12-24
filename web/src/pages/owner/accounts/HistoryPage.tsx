import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { FlowChart } from '../../../components/FlowChart';
import { LoadState } from '../../../components/LoadState';
import { Bar, Button, Empty, Heading, Icon } from '../../../components/ui';
import { useDay } from '../../../context/DayContext';
import { useAccountLinks } from '../../../hooks/useAccountLinks';
import { previousRange, profitOf, rangeOf, SPANS, totals, type Range, type Span } from '../../../lib/accounts';
import { get } from '../../../lib/api';
import { METHOD_LABEL } from '../../../lib/constants';
import { addMonths, baht, dayMonth, formatDate, monthYear, shortDate } from '../../../lib/format';
import type { Period, PeriodRow } from '../../../types';

const usePeriod = (r: (Range & { by: string }) | null) => useQuery({ queryKey: ['period', r], queryFn: () => get<Period>(`/period?from=${r!.from}&to=${r!.to}&by=${r!.by}`), enabled: r !== null, placeholderData: keepPreviousData });

export default function HistoryPage() {
  const d = useDay();
  const { toDay } = useAccountLinks();
  const [params, setParams] = useSearchParams();
  const span = SPANS.find(([s]) => s === params.get('span'))?.[0] ?? '1';
  const range = rangeOf(d.day, span), before = previousRange(range, span, d.today);
  const now = usePeriod(range), was = usePeriod(before && { ...before, by: 'month' });
  const set = (patch: { day?: string; span?: Span }) => setParams((p) => { for (const [k, v] of Object.entries(patch)) p.set(k, v); return p; });
  const step = (n: number) => set({ day: addMonths(d.day, n * Number(span)) });
  const label = span === 'all' ? 'ตลอดชีพ' : span === '1' ? monthYear(range.from, 'long') : `${monthYear(range.from)} – ${monthYear(range.to)}`;
  const daily = range.by === 'day';
  if (!now.data) return <LoadState query={now} />;
  const rows = now.data.rows.filter((r) => !daily || r.day <= d.today);
  return (
    <>
      <div className="gold p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">{span !== 'all' && <Button icon="chevron_left" className="!px-2.5" aria-label="ช่วงก่อนหน้า" onClick={() => step(-1)} />}<span className="px-3 text-title-md text-primary">{label}</span>{span !== 'all' && <Button icon="chevron_right" className="!px-2.5" aria-label="ช่วงถัดไป" onClick={() => step(1)} />}</div>
        <div className="flex flex-wrap gap-1.5">{SPANS.map(([s, n]) => <Button key={s} small active={span === s} onClick={() => set({ span: s })}>{n}</Button>)}</div></div>
      <Summary now={totals(rows)} label={label} compare={before && was.data ? { ...before, ...totals(was.data.rows) } : null} />
      <div className="grid lg:grid-cols-12 gap-4 items-start">{rows.length > 1 && <FlowChart className="lg:col-span-8" rows={[...rows].reverse()} daily={daily} />}<div className={rows.length > 1 ? 'lg:col-span-4' : 'lg:col-span-12'}><Spending period={now.data} onDay={toDay} /></div></div>
      <PeriodTable rows={rows} daily={daily} onOpen={(day) => (daily ? toDay(day) : set({ day, span: '1' }))} />
    </>
  );
}

type Totals = ReturnType<typeof totals>;
function Summary({ now: t, label, compare: c }: { now: Totals; label: string; compare: (Totals & Range) | null }) {
  const profit = profitOf(t), loss = profit < 0;
  const difference = c && profit - profitOf(c);
  const versus = !c || difference == null ? 'เงินที่เก็บได้ − ค่ามือ − รายจ่าย' : !c.revenue ? 'ช่วงก่อนหน้าไม่มีข้อมูล' : `${difference < 0 ? 'น้อยกว่า' : 'มากกว่า'}ช่วงก่อน ${baht(Math.abs(difference))} (${dayMonth(c.from)}–${dayMonth(c.to)} เหลือ ${baht(profitOf(c))})`;
  const card = (icon: string, name: string, amount: number, note: string, className: string) => <div className={`p-4 rounded-lg border flex flex-col gap-1 ${className}`}><div className="flex items-center justify-between gap-2"><span className="text-label-lg">{name}</span><Icon name={icon} /></div><div className="font-mono text-headline-md tabular-nums max-sm:text-[20px]">{baht(amount)}</div><div className="text-label-sm opacity-85">{note}</div></div>;
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4">
      {card('account_balance_wallet', 'เงินที่เก็บได้แล้ว', t.revenue, label, 'bg-primary text-on-primary border-shining-gold')}
      {card('diversity_3', 'ค่ามือหมอนวด 40%', -t.commission, 'รวมงานตัดคอร์ส', 'bg-surface-container-low border-outline-variant')}
      {card('receipt_long', 'รายจ่ายร้าน', -t.expense, 'ไม่รวมค่ามือ', 'bg-surface-container-low border-outline-variant text-error')}
      {card(loss ? 'trending_down' : 'trending_up', loss ? 'ขาดทุน' : 'ร้านเหลือจริง', profit, versus, loss ? 'bg-[#FBE9E7] text-error border-error/50' : 'bg-tertiary-container text-on-tertiary-container border-tertiary/40')}
    </div>
  );
}

function Spending({ period: p, onDay }: { period: Period; onDay: (day: string) => void }) {
  const max = Math.max(1, ...p.cats.map((c) => c.amount));
  return (
    <section className="card overflow-hidden"><div className="p-4 flex justify-between gap-2"><Heading icon="receipt_long" title="เงินจ่ายไปกับอะไร" sub="รายจ่ายร้าน ไม่รวมค่ามือ" /><b className="num text-error">{baht(-totals(p.rows).expense)}</b></div>
      <div className="p-4 pt-0 flex flex-col gap-3">{p.cats.length ? p.cats.map((c) => <div key={c.category}><div className="flex justify-between gap-2"><span>{c.category} <span className="mut">{c.n} ครั้ง</span></span><b className="num">{baht(c.amount)}</b></div><Bar percent={c.amount / max * 100} className="h-2 mt-1" /></div>) : <p className="mut">ยังไม่มีรายจ่ายในช่วงนี้</p>}</div>
      {p.expenses.length > 0 && <details className="border-t border-outline-variant"><summary className="p-4 text-label-lg cursor-pointer">ดูทุกรายการ ({p.expenses.length})</summary><div className="rows border-t border-outline-variant">{p.expenses.map((x) => <button key={x.id} type="button" className="w-full text-left p-3 px-4 flex justify-between gap-2 hover:bg-surface-container-low" onClick={() => onDay(x.day)}><span className="min-w-0"><span className="block text-label-lg break-words">{x.title}</span><span className="mut">{shortDate(x.day)} • {x.category} • {METHOD_LABEL[x.method]}</span></span><b className="num">{baht(x.amount)}</b></button>)}</div></details>}
    </section>
  );
}

const COLUMNS = 'md:grid md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.3fr)]';
function PeriodTable({ rows, daily, onOpen }: { rows: PeriodRow[]; daily: boolean; onOpen: (day: string) => void }) {
  const max = Math.max(1, ...rows.map((r) => r.revenue));
  const best = rows.length > 1 ? rows.reduce((a, r) => (profitOf(r) > profitOf(a) ? r : a)) : null;
  const money = (label: string, n: number, className: string) => <div className={`md:p-3 num ${className}`}><span className="mut md:hidden">{label} </span>{baht(n)}</div>;
  return (
    <section className="card overflow-hidden"><div className={`thead hidden ${COLUMNS}`}><div className="p-3 pl-4">{daily ? 'วันที่' : 'เดือน'}</div><div className="p-3">รายรับ</div><div className="p-3 text-right">ค่ามือ</div><div className="p-3 text-right">รายจ่าย</div><div className="p-3 text-right">กำไร</div><div className="p-3">ตรวจยอด</div></div>
      <div className="rows">{rows.length ? rows.map((r) => (
        <button key={r.day} type="button" onClick={() => onOpen(r.day)} className={`${COLUMNS} w-full text-left items-center hover:bg-surface-container-low max-md:p-4 max-md:grid max-md:grid-cols-2 max-md:gap-1`}>
          <div className="md:p-3 md:pl-4 text-label-lg text-primary">{daily ? formatDate(r.day, { weekday: 'short', day: 'numeric', month: 'short' }) : monthYear(r.day)}{r === best && <> <span className="inline-block px-2 rounded-full bg-secondary text-on-secondary text-label-sm">{daily ? 'วัน' : 'เดือน'}ที่เหลือมากสุด</span></>}<div className="mut">{r.jobs} งาน</div></div>
          <div className="md:p-3 max-md:text-right"><span className="num">{baht(r.revenue)}</span><Bar percent={r.revenue / max * 100} className="h-1.5 mt-1" /></div>
          {money('ค่ามือ', r.commission, 'md:text-right')}{money('รายจ่าย', r.expense, 'text-right')}{money('กำไร', profitOf(r), 'font-bold md:text-right')}
          <div className="md:p-3 text-label-sm max-md:text-right"><CloseState row={r} daily={daily} /></div>
        </button>)) : <Empty>ยังไม่มีข้อมูลในช่วงนี้</Empty>}</div></section>
  );
}
function CloseState({ row: r, daily }: { row: PeriodRow; daily: boolean }) {
  if (r.diff) return <b className="text-error">{r.diff < 0 ? 'เงินขาด' : 'เงินเกิน'} {baht(Math.abs(r.diff))}</b>;
  if (r.closed === r.days) return <b className="text-tertiary">ปิดยอดแล้ว ตรงกัน</b>;
  return <span className="text-on-surface-variant">ยังไม่ปิดยอด{!daily && ` ${r.days - r.closed} วัน`}{r.open > 0 && ` • ค้าง ${r.open} งาน`}</span>;
}
