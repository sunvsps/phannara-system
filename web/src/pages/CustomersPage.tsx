import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { LoadState } from '../components/LoadState';
import { Button, Empty, Heading, Icon, SearchBox, TierPill } from '../components/ui';
import { useDialog } from '../context/DialogContext';
import { useIsOwner } from '../context/SessionContext';
import { CustomerDialog } from '../features/customers/CustomerDialog';
import { CustomerFormDialog } from '../features/customers/CustomerFormDialog';
import { useDebounced } from '../hooks/useDebounced';
import { useSearchText } from '../hooks/useSearchText';
import { get, query } from '../lib/api';
import { demographics, shortDate } from '../lib/format';
import { healthText } from '../lib/health';
import type { Customer, CustomerList } from '../types';

const COLUMNS = 'lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.1fr)_minmax(0,1.1fr)_minmax(0,1.3fr)_minmax(0,1.4fr)_190px]';
const GROUPS = [['', 'ทั้งหมด'], ['member', 'สมาชิก'], ['guest', 'ลูกค้าทั่วไป']] as const;

export default function CustomersPage() {
  const owner = useIsOwner();
  const { open } = useDialog();
  const [search, setSearch] = useSearchText();
  const [params, setParams] = useSearchParams();
  const group = GROUPS.find(([k]) => k === params.get('group'))?.[0] ?? '';
  const setGroup = (k: string) => setParams((p) => { if (k) p.set('group', k); else p.delete('group'); return p; }, { replace: true });
  const text = useDebounced(search.trim());
  const q = useQuery({ queryKey: ['customers', text, group], queryFn: () => get<CustomerList>(`/customers?${query({ q: text, group })}`), placeholderData: keepPreviousData });
  const limit = owner ? 300 : 50;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3"><Heading icon="person_search" title="รายชื่อลูกค้า • Customer Directory" sub="ข้อมูลสมาชิก ข้อควรระวัง และประวัติการนวด" />
        <div className="flex flex-wrap gap-2 max-sm:w-full"><SearchBox value={search} onChange={setSearch} placeholder="ค้นหาชื่อ เบอร์ หรือประเทศ" />{owner && <Button variant="primary" icon="person_add" className="max-sm:w-full" onClick={() => open(<CustomerFormDialog />)}>เพิ่มลูกค้าใหม่</Button>}</div></div>
      <div role="group" aria-label="กรองตามกลุ่มลูกค้า" className="flex flex-wrap gap-1.5">{GROUPS.map(([k, label]) => <Button key={k} small active={group === k} onClick={() => setGroup(k)}>{label}</Button>)}</div>
      {!q.data ? <LoadState query={q} /> : <>
        <section className="card overflow-hidden"><div className={`thead hidden lg:grid ${COLUMNS} gap-x-3 p-4`}><div>ชื่อลูกค้า & หมายเหตุ</div><div>เพศ / อายุ / ประเทศ</div><div>ติดต่อ</div><div>ระดับ / คอร์ส</div><div>ข้อควรระวังทางการแพทย์</div><div>จัดการ</div></div>
          <div className="rows">{q.data.customers.length ? q.data.customers.map((c) => <CustomerRow key={c.id} customer={c} />) : <Empty>{text ? 'ไม่พบลูกค้าที่ค้นหา' : group === 'member' ? 'ยังไม่มีสมาชิก' : group === 'guest' ? 'ยังไม่มีลูกค้าทั่วไป' : 'ยังไม่มีลูกค้า ระบบจะเพิ่มให้เองเมื่อลงคิว'}</Empty>}</div></section>
        {q.data.customers.length >= limit && <p className="mut">แสดง {limit} คนล่าสุด ใช้ช่องค้นหาเพื่อหาคนอื่น</p>}</>}
    </>
  );
}

function CustomerRow({ customer: c }: { customer: Customer }) {
  const owner = useIsOwner();
  const { open } = useDialog();
  const view = () => open(<CustomerDialog id={c.id} />);
  return (
    <div className={`grid ${COLUMNS} gap-x-3 gap-y-2 p-4 items-center max-md:grid-cols-2 md:max-lg:grid-cols-3 hover:bg-surface-container-low`}>
      <button type="button" className="text-left min-w-0 max-md:col-span-2" onClick={view}><span className="block text-title-md text-primary break-words">{c.name}</span><span className="mut">{c.last ? `ล่าสุด ${shortDate(c.last.day)} ${c.last.service} กับ ${c.last.therapist}` : 'ยังไม่เคยนวด'}</span>{c.notes && <span className="mut block">{c.notes}</span>}</button>
      <div>{demographics(c)}</div><div className="break-words">{c.phone || <span className="mut">ไม่มีเบอร์</span>}</div>
      <div className="max-md:col-span-2"><TierPill tier={c.tier} />{c.courses.map((k, i) => <div key={i} className="mut mt-1">{k.package} เหลือ {k.remaining}/{k.total}</div>)}</div>
      <div className="max-md:col-span-2">{!c.health ? <span className="mut">ยังไม่เคยกรอก</span> : c.health.flag ? <span className="flex items-start gap-1 text-error font-semibold"><Icon name="warning" className="text-[18px] mt-0.5" /><span>{healthText(c.health)}</span></span> : <span className="flex items-center gap-1 text-tertiary font-semibold"><Icon name="verified_user" className="text-[18px]" />ไม่มีข้อควรระวัง</span>}</div>
      <div className="flex gap-1.5 max-md:col-span-2"><Button small aria-label={`รายละเอียด ${c.name}`} onClick={view}>รายละเอียด</Button>{owner && <Button small icon="edit" aria-label={`แก้ไข ${c.name}`} onClick={() => open(<CustomerFormDialog customer={c} />)}>แก้ไข</Button>}</div>
    </div>
  );
}
