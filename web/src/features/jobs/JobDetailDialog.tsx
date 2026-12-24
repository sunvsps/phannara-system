import type { ChangeEvent } from 'react';
import { HealthBox } from '../../components/Health';
import { ConfirmDialog, HeadEditButton, Modal } from '../../components/Modal';
import { Button, Icon, KeyValue } from '../../components/ui';
import { useDay } from '../../context/DayContext';
import { useDialog } from '../../context/DialogContext';
import { useIsOwner } from '../../context/SessionContext';
import { useAction } from '../../hooks/useAction';
import { api } from '../../lib/api';
import { PAY_LABEL } from '../../lib/constants';
import { baht, demographics, time } from '../../lib/format';
import { toJpeg } from '../../lib/image';
import { isToday, netOf, nextEnd, statusOf } from '../../lib/jobs';
import type { Job } from '../../types';
import { CustomerDialog } from '../customers/CustomerDialog';
import { CollectDialog, FixMethodDialog } from './CollectDialog';
import { JobMainButton } from './JobActions';
import { JobEditDialog } from './JobEditDialog';

export function CancelJobDialog({ job: j }: { job: Job }) {
  const act = useAction();
  return <ConfirmDialog title="ยกเลิกคิวนี้ไหม" confirm="ยกเลิกคิว" danger onConfirm={() => act(() => api('POST', `/jobs/${j.id}/cancel`), `ยกเลิกคิวแล้ว\n${j.customer} ${time(j.start_min)}`)}>{j.customer} {time(j.start_min)} ยอด {baht(j.price)} จะถูกตัดออกจากยอดรอเก็บ</ConfirmDialog>;
}
function UndoPaymentDialog({ job: j }: { job: Job }) {
  const act = useAction();
  return <ConfirmDialog title="แก้กลับเป็นยังไม่จ่ายไหม" confirm="แก้กลับ" danger onConfirm={() => act(() => api('DELETE', `/jobs/${j.id}/pay`), `แก้กลับเป็นยังไม่จ่ายแล้ว\n${j.customer} ${baht(netOf(j))}`)}>ยอด {baht(netOf(j))} และค่ามือของ {j.therapist} จะถูกตัดออกจากบัญชี{j.course_id ? ' และคืนสิทธิ์คอร์ส 1 ครั้ง' : ''}</ConfirmDialog>;
}

export function JobDetailDialog({ job: initial }: { job: Job }) {
  const d = useDay();
  const owner = useIsOwner();
  const { open } = useDialog();
  const j = d.jobs.find((x) => x.id === initial.id) ?? initial; // ข้อมูลใหม่กว่าเสมอ
  const editable = !d.closed, paid = j.status === 'paid';
  const late = j.status === 'in' && isToday(d) && d.clock > j.end_min;
  const status = paid ? 'นวดเสร็จแล้ว' : j.status === 'pend' ? statusOf(j) : late ? 'กำลังนวดอยู่ (เกินเวลา)' : j.end_min === nextEnd(d.jobs) ? 'กำลังนวดอยู่ (จะเสร็จต่อไป)' : 'กำลังนวดอยู่';
  const courses = d.courses.filter((c) => c.customer_id === j.customer_id);
  return (
    <Modal sub="รายละเอียดงานนวด • Session Detail" title={`${j.service_name} (${j.minutes} นาที)`}
      head={editable && (owner || !paid) && <HeadEditButton label="แก้ไขข้อมูล" onClick={() => open(<JobEditDialog job={j} />)} />}
      foot={<>
        {editable && (j.status === 'pend' || (j.status === 'in' && owner)) && <Button variant="danger" onClick={() => open(<CancelJobDialog job={j} />)}>ยกเลิกคิว</Button>}
        {editable && paid && owner && <><Button variant="danger" onClick={() => open(<UndoPaymentDialog job={j} />)}>แก้กลับเป็นยังไม่จ่าย</Button><Button icon="payments" onClick={() => open(<CollectDialog job={j} />)}>แก้การรับเงิน</Button></>}
        {editable && paid && !owner && (isToday(d) && !j.course_id ? <Button icon="payments" onClick={() => open(<FixMethodDialog job={j} />)}>แก้ช่องทางรับเงิน</Button> : <p className="mut">ถ้าต้องแก้ ให้เจ้าของร้านแก้</p>)}
        <JobMainButton job={j} />
      </>}>
      <section className="sec !grid grid-cols-2 sm:grid-cols-3">
        <KeyValue label="หมอนวด (Therapist)"><b className="text-title-md text-primary">{j.therapist} ({j.therapist_nick})</b>{j.requested && <><br /><span className="mut">ลูกค้าระบุ</span></>}</KeyValue>
        <KeyValue label="ระยะเวลา / เวลา"><span className="num">{j.minutes} นาที ({time(j.start_min)}–{time(j.end_min)})</span></KeyValue>
        <KeyValue label="สถานะงาน"><b className={late ? 'text-error' : 'text-secondary'}>{status}</b></KeyValue>
        {(j.oil || j.kind === 'oil') && <KeyValue label="น้ำมันที่ใช้ (Oil Used)" className="col-span-2 sm:col-span-3">{j.oil || <span className="mut">ยังไม่ได้ระบุ</span>}</KeyValue>}
      </section>
      <section className="sec"><h3 className="text-title-md text-primary">ข้อมูลลูกค้า • Customer Details</h3>
        <div className="grid sm:grid-cols-2 gap-3">
          <KeyValue label="ชื่อ & หมายเหตุ"><b>{j.customer}</b>{j.note && ` (${j.note})`}{j.phone && <><br /><span className="mut">{j.phone}</span></>}</KeyValue>
          <KeyValue label="Member Tier / คอร์ส"><b className="text-secondary">{j.tier || (j.source === 'walkin' ? 'Walk-in Guest' : 'Standard Guest')}</b>{courses.map((c) => <div key={c.id}>{c.package} (เหลือ {c.remaining} ครั้ง)</div>)}</KeyValue>
          <KeyValue label="เพศ / อายุ / ประเทศ">{demographics(j)}</KeyValue><KeyValue label="เตียง / เก้าอี้">{j.bed}</KeyValue>
        </div>
        {j.customer_id && <div><Button small icon="person" onClick={() => open(<CustomerDialog id={j.customer_id!} />)}>ดูประวัติลูกค้า</Button></div>}</section>
      <section className="sec"><h3 className="text-title-md text-primary">ข้อควรระวังทางการแพทย์ • Health & Medical Alerts</h3><div className="flex flex-col sm:flex-row justify-between gap-4">{!j.health && j.source === 'past' ? <p className="text-body-md text-on-surface-variant">งานนี้ลงย้อนหลัง ไม่ได้บันทึกข้อมูลสุขภาพไว้</p> : <HealthBox health={j.health} />}<PaperForm job={j} /></div></section>
      <section className="p-4 rounded-lg bg-secondary-container border border-shining-gold grid grid-cols-2 sm:grid-cols-3 gap-3">
        <KeyValue label="ราคาอ้างอิง / ราคาจริง"><span className="num">{baht(j.price)}{paid && j.net !== j.price && <> → <b>{baht(netOf(j))}</b></>}</span>{j.promo_name && <><br /><span className="mut">{j.promo_name}</span></>}</KeyValue>
        <KeyValue label="สถานะการจ่าย"><b>{paid ? 'จ่ายแล้ว' : 'ยังไม่ได้จ่าย'}</b></KeyValue>
        <KeyValue label="วิธีชำระเงิน">{j.pay_method ? <>{PAY_LABEL[j.pay_method]}{j.course_package && <><br /><span className="mut">{j.course_package}</span></>}</> : 'รอชำระหลังนวด'}</KeyValue>
      </section>
    </Modal>
  );
}

/** รูปใบกรอกข้อมูลลายมือของลูกค้า */
function PaperForm({ job: j }: { job: Job }) {
  const act = useAction();
  const upload = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target, file = input.files?.[0];
    if (!file) return;
    await act(async () => api('PUT', `/jobs/${j.id}/form`, await toJpeg(file)), `บันทึกรูปแล้ว\n${j.customer}`, { keepOpen: true });
    input.value = '';
  };
  return (
    <div className="shrink-0 flex flex-col gap-1.5 sm:w-[170px]"><span className="mut">ใบกรอกข้อมูลลูกค้า (ลายมือ)</span>
      {j.has_form && <a href={`/api/jobs/${j.id}/form`} target="_blank" rel="noopener"><img src={`/api/jobs/${j.id}/form`} alt={`ใบกรอกข้อมูลของ ${j.customer}`} className="w-full h-28 object-cover rounded border border-shining-gold" /></a>}
      <label className="btn sm cursor-pointer"><Icon name="photo_camera" />{j.has_form ? 'เปลี่ยนรูป' : 'ถ่าย / แนบรูป'}<input type="file" accept="image/*" className="sr-only" onChange={upload} /></label></div>
  );
}
