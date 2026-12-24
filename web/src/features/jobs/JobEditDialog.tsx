import { useEffect, useState, type FormEvent } from 'react';
import { HealthForm } from '../../components/Health';
import { Modal } from '../../components/Modal';
import { ServicePicker } from '../../components/ServicePicker';
import { TimeField } from '../../components/TimeField';
import { Button, Field, KeyValue, Select, type Option } from '../../components/ui';
import { useDay } from '../../context/DayContext';
import { useDialog } from '../../context/DialogContext';
import { useNotice } from '../../context/NoticeContext';
import { useIsOwner } from '../../context/SessionContext';
import { useAction } from '../../hooks/useAction';
import { useForm } from '../../hooks/useForm';
import { api } from '../../lib/api';
import { CLOSE, OPEN } from '../../lib/constants';
import { focusField } from '../../lib/focusField';
import { baht, shortDate } from '../../lib/format';
import { healthProblem, sameHealth, toDraft, toHealth } from '../../lib/health';
import { bedsFor } from '../../lib/jobs';
import type { Job, Service } from '../../types';
import { JobDetailDialog } from './JobDetailDialog';

/** at = 'health' เปิดมาที่ข้อมูลสุขภาพเลย */
export function JobEditDialog({ job: j, at }: { job: Job; at?: 'health' }) {
  const d = useDay();
  const owner = useIsOwner();
  const { open } = useDialog();
  const act = useAction();
  const { notify } = useNotice();
  const paid = j.status === 'paid';
  const [service, setService] = useState<Service | undefined>(() => d.services.find((s) => s.name === j.service_name && s.minutes === j.minutes));
  const [before] = useState(() => toDraft(j.health ?? (j.known_health?.flag ? j.known_health : null)));
  const [health, setHealth] = useState(before);
  const f = useForm({ customer: j.customer, note: j.note, phone: j.phone ?? '', day: j.day, price: String(j.price), therapist: String(j.therapist_id), bed: String(j.bed_id), start: String(j.start_min), oil: j.oil });
  const v = f.values;
  const beds = bedsFor(d.beds, service && (service.name !== j.service_name || service.minutes !== j.minutes) ? service.kind : j.kind);
  const therapists: Option[] = [...(d.therapists.some((t) => t.id === j.therapist_id) ? [] : [[j.therapist_id, j.therapist] as Option]), ...d.therapists.map((t): Option => [t.id, `${t.name} (${t.nick})`])];
  const pickService = (s: Service) => {
    const options = bedsFor(d.beds, s.kind);
    setService(s);
    f.set({ price: String(s.price), bed: options.some((b) => String(b.id) === v.bed) ? v.bed : String(options[0]?.id ?? '') });
  };
  useEffect(() => { if (at) document.querySelector(`dialog[open] [data-field="${at}"]`)?.scrollIntoView({ block: 'center' }); }, [at]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const problem = sameHealth(health, before) ? null : healthProblem(health);
    if (problem) { notify(problem, 'bad'); return focusField('health'); }
    act(() => api('PUT', `/jobs/${j.id}`, {
      customer: v.customer, note: v.note, oil: v.oil, therapistId: v.therapist, bedId: v.bed, start: Number(v.start),
      ...(v.phone !== (j.phone ?? '') && { phone: v.phone }), ...(j.status === 'pend' && { day: v.day }), ...(!paid && service && { serviceId: service.id }), ...(owner && { price: Number(v.price) }),
      ...(health.flag !== null && !sameHealth(health, before) && { health: toHealth(health) }),
    }), v.day !== d.day ? `ย้ายคิวแล้ว\n${v.customer} ไปวันที่ ${shortDate(v.day)}` : `บันทึกการแก้ไขแล้ว\n${v.customer}`);
  };
  return (
    <Modal sub="แก้ไขข้อมูล • Session Detail" title={j.customer} foot={<><Button onClick={() => open(<JobDetailDialog job={j} />)}>ยกเลิก</Button><Button type="submit" form="job-edit" variant="primary" icon="save">บันทึกการแก้ไข</Button></>}>
      <form id="job-edit" onSubmit={submit} className="flex flex-col gap-4">
        <section className="sec !grid sm:grid-cols-2">
          <Field label="ชื่อลูกค้า" required><input {...f.bind('customer')} maxLength={120} required /></Field>
          <Field label="หมายเหตุ"><input {...f.bind('note')} maxLength={300} placeholder="เช่น ขอเน้นสะบักขวา" /></Field>
          <Field label="เบอร์ / Line"><input {...f.bind('phone')} maxLength={60} /></Field>
          {j.status === 'pend' ? <Field label="วันที่นัด"><input {...f.bind('day')} type="date" min={d.today} required /></Field> : <KeyValue label="วันที่">{shortDate(j.day)}</KeyValue>}
          {paid ? <KeyValue label="โปรแกรมนวด">{j.service_name} ({j.minutes} นาที)</KeyValue> : <div className="sm:col-span-2"><ServicePicker services={d.services} value={service?.id} onChange={pickService} fallback={`ตอนนี้: ${j.service_name} (${j.minutes} นาที)`} /></div>}
          {owner ? <Field label="ราคาเต็ม (บาท)"><input {...f.bind('price')} type="number" inputMode="numeric" min={1} step={1} required /></Field> : <KeyValue label="ราคาเต็ม (แก้ได้เฉพาะเจ้าของร้าน)"><span className="num">{baht(Number(v.price))}</span></KeyValue>}
          <Field label="หมอนวด"><Select {...f.bind('therapist')} options={therapists} /></Field>
          <Field label="เตียง / เก้าอี้"><Select {...f.bind('bed')} options={beds.map((b): Option => [b.id, b.name])} /></Field>
          <TimeField label="เวลาเริ่ม" value={Number(v.start)} onChange={(m) => f.set({ start: String(m) })} min={OPEN} max={CLOSE - (service?.minutes ?? j.minutes)} />
          <Field label="น้ำมันที่ใช้ (Oil Used)"><input {...f.bind('oil')} maxLength={120} placeholder="เช่น Lavender" /></Field>
        </section>
        <HealthForm value={health} onChange={setHealth} required={false} />
      </form>
    </Modal>
  );
}
