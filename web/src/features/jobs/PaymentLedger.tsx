import { useSearchParams } from 'react-router-dom';
import { Button, Empty, Heading, Pill, SearchBox } from '../../components/ui';
import { useDay } from '../../context/DayContext';
import { useDialog } from '../../context/DialogContext';
import { useSearchText } from '../../hooks/useSearchText';
import { PAY_LABEL, STATUS_LABEL } from '../../lib/constants';
import { baht, time } from '../../lib/format';
import { netOf, searchJobs, statusOf, totalNet } from '../../lib/jobs';
import type { Job, JobStatus } from '../../types';
import { JobMainButton } from './JobActions';
import { JobDetailDialog } from './JobDetailDialog';

const COLUMNS = 'md:grid md:grid-cols-[minmax(0,1.4fr)_minmax(0,.9fr)_minmax(0,1.05fr)_minmax(0,.85fr)_minmax(0,1.75fr)]';
const ORDER: Record<JobStatus, number> = { in: 0, pend: 1, paid: 2 }; // งานที่ต้องเก็บเงินอยู่บน

/** รายการรับชำระเงินของวัน */
export function PaymentLedger() {
  const { jobs } = useDay();
  const [params, setParams] = useSearchParams();
  const asked = params.get('status') ?? '';
  const filter = Object.hasOwn(STATUS_LABEL, asked) ? asked as JobStatus : 'all';
  const setFilter = (s: JobStatus | 'all') => setParams((p) => { if (s === 'all') p.delete('status'); else p.set('status', s); return p; }, { replace: true });
  const [search, setSearch] = useSearchText();
  const found = searchJobs(jobs, search);
  const list = found.filter((j) => filter === 'all' || j.status === filter).sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  const paid = list.filter((j) => j.status === 'paid'), waiting = list.filter((j) => j.status !== 'paid');
  const filtering = filter !== 'all' || search.trim() !== '';
  const clear = () => { setFilter('all'); setSearch(''); };
  return (
    <section className="card overflow-hidden" aria-label="รายการรับชำระเงิน">
      <div className="p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3"><Heading icon="receipt" title="รายการรับชำระเงิน" sub="กดที่รายการเพื่อดูรายละเอียดงาน" /><SearchBox value={search} onChange={setSearch} placeholder="ค้นหาชื่อ เบอร์ หรือหมอนวด" /></div>
        <div role="group" aria-label="กรองตามสถานะ" className="flex flex-wrap gap-1.5"><Button small active={filter === 'all'} onClick={() => setFilter('all')}>ทั้งหมด {found.length}</Button>{(Object.keys(STATUS_LABEL) as JobStatus[]).map((s) => <Button key={s} small active={filter === s} onClick={() => setFilter(s)}>{STATUS_LABEL[s]} {found.filter((j) => j.status === s).length}</Button>)}{filtering && <Button small icon="close" onClick={clear}>ล้างตัวกรอง</Button>}</div></div>
      <div className={`thead hidden ${COLUMNS}`}><div className="p-3 pl-4">เวลา / โปรแกรม</div><div className="p-3">หมอนวด</div><div className="p-3">ลูกค้า & สมาชิก</div><div className="p-3">ราคาอ้างอิง → สุทธิ</div><div className="p-3">สถานะ / รับชำระ</div></div>
      <div className="rows">{list.length ? list.map((j) => <LedgerRow key={j.id} job={j} />) : <Empty>{filtering ? 'ไม่พบรายการที่ค้นหา' : 'ไม่มีรายการ'}</Empty>}</div>
      <div className="border-t border-shining-gold bg-surface-container-low p-4 flex flex-wrap gap-2 justify-between text-title-md"><span>{filtering && 'เฉพาะที่กรอง: '}เก็บได้แล้ว {paid.length} งาน <b className="num !text-[16px]">{baht(totalNet(paid))}</b></span>{waiting.length > 0 && <span className="text-on-surface-variant">รอเก็บ {waiting.length} งาน <b className="num !text-[16px]">{baht(totalNet(waiting))}</b></span>}</div>
    </section>
  );
}

function LedgerRow({ job: j }: { job: Job }) {
  const { open } = useDialog();
  const paid = j.status === 'paid';
  return (
    // แตะที่ไหนในแถวก็เปิดรายละเอียด ปุ่มแรกมีไว้ให้คีย์บอร์ดและโปรแกรมอ่านจอ
    <div onClick={(e) => { if (!(e.target as Element).closest('button')) open(<JobDetailDialog job={j} />); }} className={`${COLUMNS} cursor-pointer hover:bg-surface-container-low max-md:p-4 max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-3 max-md:gap-y-1.5 items-center ${paid ? '' : 'bg-secondary-container/40'}`}>
      <button type="button" className="md:p-3 md:pl-4 text-left max-md:order-3 max-md:col-span-2" onClick={() => open(<JobDetailDialog job={j} />)}><span className="block text-label-lg text-primary">{j.service_name} ({j.minutes}m)</span><span className="mut">{time(j.start_min)}–{time(j.end_min)} • {j.bed}</span></button>
      <div className="md:p-3 max-md:order-4">{j.therapist}</div><div className="md:p-3 min-w-0 max-md:order-1"><div className="truncate max-md:text-title-md">{j.customer}</div><div className="mut">{j.tier}</div></div>
      <div className="md:p-3 num max-md:order-2 max-md:text-right">{paid && j.net !== j.price && <><s className="text-on-surface-variant">{baht(j.price)}</s> → </>}<b>{j.pay_method === 'course' ? 'ใช้คอร์ส' : baht(netOf(j))}</b>{j.promo_name && <div className="mut font-body whitespace-normal">{j.promo_name}</div>}</div>
      <div className="md:p-3 flex flex-wrap items-center gap-2 max-md:order-5 max-md:flex-col max-md:items-end max-md:gap-1">{paid ? <Pill tone="in">จ่ายแล้ว • {PAY_LABEL[j.pay_method!]}</Pill> : <><Pill tone={j.status}>{statusOf(j)}</Pill><JobMainButton job={j} small /></>}</div>
    </div>
  );
}
