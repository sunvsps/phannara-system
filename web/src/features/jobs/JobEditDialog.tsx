import { useState, type FormEvent } from 'react';
import { HealthForm } from '../../components/Health';
import { Modal } from '../../components/Modal';
import { ServicePicker } from '../../components/ServicePicker';
import { Button, Field, KeyValue, Select, type Option } from '../../components/ui';
import { useDay } from '../../context/DayContext';
import { useDialog } from '../../context/DialogContext';
import { useIsOwner } from '../../context/SessionContext';
import { useAction } from '../../hooks/useAction';
import { useForm } from '../../hooks/useForm';
import { api } from '../../lib/api';
import { baht, shortDate } from '../../lib/format';
import { sameHealth, toDraft, toHealth } from '../../lib/health';
import { bedsFor, hourOptions, minuteOptions } from '../../lib/jobs';
import type { Job, Service } from '../../types';
import { JobDetailDialog } from './JobDetailDialog';

export function JobEditDialog({ job: j }: { job: Job }) {
  const d = useDay();
  const owner = useIsOwner();
  const { open } = useDialog();
  const act = useAction();
  const paid = j.status === 'paid';
  const [service, setService] = useState<Service | undefined>(() => d.services.find((s) => s.name === j.service_name && s.minutes === j.minutes));
  const [before] = useState(() => toDraft(j.health ?? (j.known_health?.flag ? j.known_health : null)));
  const [health, setHealth] = useState(before);
  const f = useForm({ customer: j.customer, note: j.note, phone: j.phone ?? '', day: j.day, price: String(j.price), therapist: String(j.therapist_id), bed: String(j.bed_id), h: String(Math.floor(j.start_min / 60)), m: String(j.start_min % 60), oil: j.oil });
  const v = f.values;
  const beds = bedsFor(d.beds, service?.kind ?? j.kind);
  const therapists: Option[] = [...(d.therapists.some((t) => t.id === j.therapist_id) ? [] : [[j.therapist_id, j.therapist] as Option]), ...d.therapists.map((t): Option => [t.id, `${t.name} (${t.nick})`])];
  const pickService = (s: Service) => {
    const options = bedsFor(d.beds, s.kind);
    setService(s);
    f.set({ price: String(s.price), bed: options.some((b) => String(b.id) === v.bed) ? v.bed : String(options[0]?.id ?? '') });
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    act(() => api('PUT', `/jobs/${j.id}`, {
      customer: v.customer, note: v.note, oil: v.oil, therapistId: Number(v.therapist), bedId: Number(v.bed), start: Number(v.h) * 60 + Number(v.m),
      ...(v.phone !== (j.phone ?? '') && { phone: v.phone }), ...(j.status === 'pend' && { day: v.day }), ...(!paid && service && { serviceId: service.id }), ...(owner && { price: Number(v.price) }),
      ...(health.flag !== null && !sameHealth(health, before) && { health: toHealth(health) }),
    }), v.day !== d.day ? `ย้ายไป ${shortDate(v.day)} แล้ว` : 'บันทึกการแก้ไขแล้ว');
  };
  return (
    <Modal sub="แก้ไขข้อมูล • Session Detail" title={j.customer} foot={<><Button onClick={() => open(<JobDetailDialog job={j} />)}>ยกเลิก</Button><Button type="submit" form="job-edit" variant="primary" icon="save">บันทึกการแก้ไข</Button></>}>
      <form id="job-edit" onSubmit={submit} className="flex flex-col gap-4">
        <section className="sec !grid sm:grid-cols-2">
          <Field label="ชื่อลูกค้า" required><input {...f.bind('customer')} maxLength={120} required /></Field>
          <Field label="หมายเหตุ"><input {...f.bind('note')} maxLength={300} placeholder="เช่น ขอเน้นสะบักขวา" /></Field>
          <Field label="เบอร์ / Line"><input {...f.bind('phone')} maxLength={60} /></Field>
          {j.status === 'pend' ? <Field label="วันที่นัด"><input {...f.bind('day')} type="date" min={d.today} required /></Field> : <KeyValue label="วันที่">{shortDate(j.day)}</KeyValue>}
          {paid ? <KeyValue label="โปรแกรมนวด">{j.service_name} ({j.minutes} นาที)</KeyValue> : <div className="sm:col-span-2"><ServicePicker services={d.services} value={service?.id} onChange={pickService} fallback={`${j.service_name} (${j.minutes} นาที)`} /></div>}
          {owner ? <Field label="ราคาเต็ม (บาท)"><input {...f.bind('price')} type="number" inputMode="numeric" min={1} step={1} required /></Field> : <KeyValue label="ราคาเต็ม (แก้ได้เฉพาะเจ้าของร้าน)"><span className="num">{baht(Number(v.price))}</span></KeyValue>}
          <Field label="หมอนวด"><Select {...f.bind('therapist')} options={therapists} /></Field>
          <Field label="เตียง / เก้าอี้"><Select {...f.bind('bed')} options={beds.map((b): Option => [b.id, b.name])} /></Field>
          <div className="grid grid-cols-2 gap-2"><Field label="เวลาเริ่ม"><Select {...f.bind('h')} options={hourOptions(Math.floor(j.start_min / 60))} /></Field><Field label="นาที"><Select {...f.bind('m')} options={minuteOptions(j.start_min % 60)} /></Field></div>
          <Field label="น้ำมันที่ใช้ (Oil Used)"><input {...f.bind('oil')} maxLength={120} placeholder="เช่น Lavender" /></Field>
        </section>
        <HealthForm value={health} onChange={setHealth} required={false} />
      </form>
    </Modal>
  );
}
