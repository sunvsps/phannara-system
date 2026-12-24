import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { HealthBox } from '../../components/Health';
import { LoadState } from '../../components/LoadState';
import { ConfirmDialog, HeadEditButton, Modal } from '../../components/Modal';
import { Button, KeyValue, TierPill } from '../../components/ui';
import { useDialog } from '../../context/DialogContext';
import { useIsOwner } from '../../context/SessionContext';
import { useAction } from '../../hooks/useAction';
import { api, get } from '../../lib/api';
import { PAY_LABEL } from '../../lib/constants';
import { baht, demographics, shortDate, time } from '../../lib/format';
import type { CustomerDetail, Visit } from '../../types';
import { CourseSaleDialog } from '../courses/CourseSaleDialog';
import { CustomerFormDialog } from './CustomerFormDialog';

export const useCustomer = (id: string) => useQuery({ queryKey: ['customer', id], queryFn: () => get<CustomerDetail>(`/customers/${id}`) });
const SUB = 'โปรไฟล์ลูกค้า • Customer Profile';

export function CustomerDialog({ id }: { id: string }) {
  const q = useCustomer(id);
  return q.data ? <Profile customer={q.data} /> : <Modal sub={SUB} title="ลูกค้า"><LoadState query={q} /></Modal>;
}

function Profile({ customer: c }: { customer: CustomerDetail }) {
  const owner = useIsOwner();
  const { open } = useDialog();
  const title = (text: string) => <h3 className="text-title-md text-primary">{text}</h3>;
  return (
    <Modal sub={SUB} title={c.name} head={owner && <HeadEditButton label="แก้ไข (Admin)" onClick={() => open(<CustomerFormDialog customer={c} />)} />}>
      <section className="sec !grid sm:grid-cols-3"><KeyValue label="ติดต่อ">{c.phone || 'ไม่มีเบอร์'}</KeyValue><KeyValue label="เพศ / อายุ / ประเทศ">{demographics(c)}</KeyValue><KeyValue label="ระดับสมาชิก"><TierPill tier={c.tier} /></KeyValue></section>
      <section className="sec"><div className="flex items-center justify-between gap-2">{title('คอร์สคงเหลือ')}{owner && <Button small icon="add_card" onClick={() => open(<CourseSaleDialog customer={c} />)}>ขายคอร์ส</Button>}</div>
        {c.courses.length ? c.courses.map((k) => <div key={k.id} className="flex justify-between gap-2"><span>{k.package}<br /><span className="mut">หมดอายุ {shortDate(k.expires)}</span></span><b className="num">{k.remaining} / {k.total} ครั้ง</b></div>) : <p className="mut">ไม่มีคอร์ส</p>}</section>
      {c.notes && <section className="sec">{title('ความชอบส่วนตัว / หมายเหตุ')}<p>{c.notes}</p></section>}
      <section className="sec">{title('ข้อควรระวังทางการแพทย์')}<HealthBox health={c.health} /></section>
      <Visits visits={c.history} heading={title('ประวัติการเข้ารับบริการ (Visit History)')} />
      {owner && <Button variant="danger" icon="delete" className="self-start" onClick={() => open(<DeleteCustomerDialog customer={c} />)}>ลบข้อมูลลูกค้า</Button>}
    </Modal>
  );
}

function DeleteCustomerDialog({ customer: c }: { customer: CustomerDetail }) {
  const act = useAction();
  return <ConfirmDialog title="ลบข้อมูลลูกค้าคนนี้ไหม" confirm="ลบถาวร" danger onConfirm={() => act(() => api('DELETE', `/customers/${c.id}`), 'ลบข้อมูลลูกค้าแล้ว')}>ชื่อ เบอร์ ข้อมูลสุขภาพ หมายเหตุ และรูปใบกรอกของ <b>{c.name}</b> จะถูกลบถาวร เอากลับมาไม่ได้ ส่วนประวัติงานและยอดเงินยังอยู่ในบัญชี แต่ไม่บอกว่าเป็นใคร</ConfirmDialog>;
}

function Visits({ visits, heading }: { visits: Visit[]; heading: React.ReactNode }) {
  const [all, setAll] = useState(false);
  const n = visits.length;
  return (
    <section className="sec"><div className="flex flex-wrap items-center justify-between gap-2">{heading}<span className="px-2.5 py-1 rounded-full bg-secondary-container border border-shining-gold text-label-sm">เคยนวดทั้งหมด {n} ครั้ง</span></div>
      {n ? visits.slice(0, all ? n : 2).map((v, i) => <div key={i} className="card p-3 flex justify-between gap-2"><div><div className="text-label-lg text-primary">#{n - i} {v.service_name} ({v.minutes}m)</div><div className="mut">{[`${shortDate(v.day)} ${time(v.start_min)}`, v.nick, v.bed, v.promo_name].filter(Boolean).join(' • ')}</div></div><div className="text-right"><b className="num">{v.pay_method === 'course' ? 'คอร์ส' : baht(v.net)}</b>{v.pay_method !== 'course' && <div className="mut">{PAY_LABEL[v.pay_method]}</div>}</div></div>) : <p className="mut">ยังไม่เคยนวด</p>}
      {n > 2 && <Button icon={all ? 'expand_less' : 'expand_more'} onClick={() => setAll(!all)}>{all ? 'ซ่อนประวัติเก่า' : `ดูประวัตินวดทั้งหมด (${n} ครั้ง)`}</Button>}</section>
  );
}
