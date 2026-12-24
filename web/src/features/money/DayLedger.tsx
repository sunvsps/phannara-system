import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button, Empty, Heading, Icon } from '../../components/ui';
import { useDay } from '../../context/DayContext';
import { useDialog } from '../../context/DialogContext';
import { METHOD_LABEL, PAY_LABEL } from '../../lib/constants';
import { baht, time } from '../../lib/format';
import { statusOf } from '../../lib/jobs';
import type { Accounts, Job } from '../../types';
import { JobMainButton } from '../jobs/JobActions';
import { JobDetailDialog } from '../jobs/JobDetailDialog';
import { ExpenseDialog } from './ExpenseDialog';

const FILTERS = ['all', 'in', 'out', 'wait'] as const;
type Filter = (typeof FILTERS)[number];
interface Entry { key: string; direction: 'in' | 'out'; title: string; detail: string; note: string; amount: number; by?: string; onOpen?: () => void }
interface Props { accounts: Accounts; when: string; editable: boolean }

/** สมุดรายวัน: เงินเข้าออกทุกรายการของวัน */
export function DayLedger({ accounts: a, when, editable }: Props) {
  const { jobs } = useDay();
  const { open } = useDialog();
  const [params, setParams] = useSearchParams();
  const filter = FILTERS.find((k) => k === params.get('show')) ?? 'all';
  const setFilter = (k: Filter) => setParams((p) => { if (k === 'all') p.delete('show'); else p.set('show', k); return p; }, { replace: true });
  const unpaid = jobs.filter((j) => j.status !== 'paid'), booked = unpaid.filter((j) => j.status === 'pend').length;
  const entries: Entry[] = [
    ...[...a.expenses].reverse().map((x): Entry => ({ key: `e${x.id}`, direction: 'out', title: x.title, detail: `${x.category} • ${METHOD_LABEL[x.method]}`, note: 'รายจ่ายร้าน', amount: -x.amount, by: a.who[`e${x.id}`], onOpen: editable ? () => open(<ExpenseDialog day={a.day} expense={x} />) : undefined })),
    ...a.courseSales.map((k): Entry => ({ key: `k${k.id}`, direction: 'in', title: k.customer, detail: `ขายคอร์ส • ${k.package} ${k.total} ครั้ง • ${METHOD_LABEL[k.pay_method]}`, note: 'รับเงินแล้วทั้งก้อน ยังต้องนวดให้ตามจำนวนครั้ง', amount: k.price, by: a.who[`k${k.id}`] })),
    ...jobs.filter((j) => j.status === 'paid').sort((x, y) => y.start_min - x.start_min).map((j): Entry => ({
      key: `j${j.id}`, direction: 'in', title: j.customer, detail: [time(j.start_min), `${j.service_name} ${j.minutes} นาที`, PAY_LABEL[j.pay_method!], j.promo_name].filter(Boolean).join(' • '),
      note: `ค่ามือ ${j.therapist} ${baht(j.commission ?? 0)}${j.pay_method === 'course' ? ' • ลูกค้าจ่ายเงินไปแล้วตอนซื้อคอร์ส' : ` • ร้านได้ ${baht((j.net ?? 0) - (j.commission ?? 0))}`}`, amount: j.net ?? 0, by: a.who[`j${j.id}`], onOpen: () => open(<JobDetailDialog job={j} />),
    })),
  ];
  const shown = entries.filter((x) => filter === 'all' || x.direction === filter);
  const filters: [Filter, string][] = [['all', 'ทั้งหมด'], ['in', 'เงินเข้า'], ['out', 'เงินออก'], ['wait', `ยังไม่จ่าย ${unpaid.length}`]];
  let list: ReactNode;
  if (filter === 'wait') list = unpaid.length ? unpaid.map((j) => <UnpaidRow key={j.id} job={j} />) : <Empty>เก็บเงินครบทุกงานแล้ว</Empty>;
  else list = shown.length ? shown.map((x) => <EntryRow key={x.key} entry={x} />) : <Empty>ยังไม่มีรายการ</Empty>;
  return (
    <section className="card overflow-hidden lg:col-span-7" aria-label={`รายการ${when}`}>
      <div className="p-4 flex flex-wrap items-center justify-between gap-3"><Heading icon="menu_book" title={`รายการ${when}`} sub="แตะรายการเพื่อดูหรือแก้" /><div className="flex flex-wrap gap-1.5">{filters.map(([k, n]) => <Button key={k} small active={filter === k} onClick={() => setFilter(k)}>{n}</Button>)}</div></div>
      <div className="rows border-t border-outline-variant">{list}</div>
      {filter === 'all' && booked > 0 && editable && <p className="p-4 mut border-t border-outline-variant">มีคิวจองที่ยังไม่เช็คอินอีก {booked} งาน</p>}
    </section>
  );
}

function EntryRow({ entry: x }: { entry: Entry }) {
  const income = x.direction === 'in';
  const body = <>
    <span className={`w-10 h-10 rounded-full inline-flex items-center justify-center ${income ? 'bg-tertiary-container text-[#137C52]' : 'bg-secondary-container text-secondary'}`}><Icon name={income ? 'south_west' : 'north_east'} /></span>
    <span className="min-w-0"><b className="block text-title-md text-primary break-words">{x.title}</b><span className="mut block">{x.detail}</span><span className="mut block">{x.note}</span>{x.by && <span className="mut block">บันทึกโดย {x.by}</span>}</span>
    <b className={`num !text-[18px] ${x.amount > 0 ? 'text-[#137C52]' : x.amount < 0 ? 'text-error' : ''}`}>{x.amount > 0 && '+'}{x.amount ? baht(x.amount) : 'ตัดคอร์ส'}</b></>;
  const layout = 'w-full text-left p-4 grid grid-cols-[40px_minmax(0,1fr)_auto] gap-3 items-start';
  return x.onOpen ? <button type="button" className={`${layout} hover:bg-surface-container-low`} onClick={x.onOpen}>{body}</button> : <div className={layout}>{body}</div>;
}

function UnpaidRow({ job: j }: { job: Job }) {
  const { open } = useDialog();
  return <div className="p-4 flex flex-wrap items-center justify-between gap-3"><button type="button" className="text-left min-w-0 min-h-[44px]" onClick={() => open(<JobDetailDialog job={j} />)}><b className="text-title-md text-primary">{j.customer}</b> <span className="num">{baht(j.price)}</span><span className="mut block">{time(j.start_min)} • {j.service_name} • {j.therapist} • {statusOf(j)}</span></button><JobMainButton job={j} /></div>;
}
