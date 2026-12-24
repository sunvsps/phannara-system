import { useRef, useState } from 'react';
import { CustomerSuggest } from '../../components/CustomerSuggest';
import { HealthForm } from '../../components/Health';
import { Modal } from '../../components/Modal';
import { ServicePicker } from '../../components/ServicePicker';
import { TimeField } from '../../components/TimeField';
import { Button, CourseTag, Field, Icon, Select, type Option } from '../../components/ui';
import { useDay } from '../../context/DayContext';
import { useNotice } from '../../context/NoticeContext';
import { useAction } from '../../hooks/useAction';
import { api, ApiError, messageOf } from '../../lib/api';
import { CLOSE, OPEN } from '../../lib/constants';
import { focusField } from '../../lib/focusField';
import { baht, isPartialPhone, shortDate, sum, time } from '../../lib/format';
import { healthProblem } from '../../lib/health';
import { bedsFor } from '../../lib/jobs';
import type { Customer, Gender, PreviewResult } from '../../types';
import { BookingSummary } from './BookingSummary';
import { PlanPanel } from './PlanPanel';
import { toItem, useBooking, type Guest, type Preset, type Source } from './useBooking';

interface Created { jobs: { customer: string; status: string; therapist: string; start: number }[] }

export function BookingDialog({ source, preset }: { source: Source; preset?: Preset }) {
  const d = useDay();
  const b = useBooking(source, preset);
  const act = useAction();
  const { notify } = useNotice();
  const [review, setReview] = useState(false);
  const [duplicate, setDuplicate] = useState(false); // ระบบเตือนแล้วว่าลูกค้ามีคิวเวลานี้อยู่ กดยืนยันอีกครั้ง = ตั้งใจ
  const nameInput = useRef<HTMLInputElement>(null);
  const walkin = source === 'walkin', many = b.all.length > 1;
  const g = b.current, mine = b.results.at(-1);
  const service = d.services.find((s) => s.id === g.serviceId); // หายได้ถ้าเจ้าของร้านเพิ่งปิดโปรแกรม
  const line = b.plan?.line ?? [];
  const nameOf = (id: string) => d.therapists.find((t) => t.id === id)?.name ?? '';
  const therapistOptions: Option[] = [
    ['', `ตามลำดับคิว${!g.therapistId && mine?.therapist ? `: ${mine.therapist}` : ''}`],
    ...line.map((q, i): Option => [q.id, `ลูกค้าขอ ${nameOf(q.id)} (คิวที่ ${i + 1} • ${q.n} งาน • ${q.wait ? `รอ ${q.wait} นาที` : 'ว่าง'})`]),
    ...d.therapists.filter((t) => !line.some((q) => q.id === t.id)).map((t): Option => [t.id, `ลูกค้าขอ ${t.name} (ไม่ว่างเวลานี้)`]),
  ];
  const bedOptions: Option[] = [
    ['', `จัดอัตโนมัติ${!g.bedId && mine?.bed ? `: ${mine.bed}` : ''}`],
    ...(service ? bedsFor(d.beds, service.kind) : []).map((x): Option => [x.id, `${x.name}${b.plan ? (b.plan.beds.includes(x.id) ? ' (ว่าง)' : ' (ไม่ว่าง)') : ''}`]),
  ];
  const hasName = () => {
    if (g.customer.trim()) return true;
    notify('ใส่ชื่อลูกค้าก่อน', 'bad');
    nameInput.current?.focus();
    return false;
  };
  const healthDone = (list: Guest[]) => {
    const missing = walkin && list.find((x) => healthProblem(x.health));
    if (missing) notify(`${missing.customer.trim()}: ${healthProblem(missing.health)}`, 'bad');
    if (missing === g) focusField('health');
    return !missing;
  };
  const save = async () => {
    // ระหว่างที่ตรวจ อีกเครื่องอาจลงคิวไปแล้ว ถ้าหมอ เตียง เวลา หรือราคาไม่ตรงกับที่เห็น ต้องให้ตรวจใหม่
    const key = (l: PreviewResult[] = []) => JSON.stringify(l.map((r) => [r.error, r.therapist, r.bed, r.start, r.price]));
    const seen = key(b.results), fresh = await b.refetch();
    if (fresh.isError || key(fresh.data?.results) !== seen) return notify(fresh.isError ? messageOf(fresh.error) : 'คิวเพิ่งเปลี่ยน ตรวจข้อมูลใหม่อีกครั้งก่อนยืนยัน', 'bad');
    const ok = await act(() => api<Created>('POST', '/jobs', { day: b.day, source, items: b.all.map((x) => toItem(x, source)), ...(duplicate && { allowDuplicate: true }) }).catch((e) => { if (e instanceof ApiError && e.code === 'DUPLICATE') setDuplicate(true); throw e; }),
      ({ jobs }) => `${walkin ? 'บันทึก Walk-in แล้ว' : 'ลงคิวแล้ว'}${b.day === d.today ? '' : ` วันที่ ${shortDate(b.day)}`}\n${jobs.map((j) => `${j.customer} ${j.status === 'in' ? `เริ่มนวดกับ ${j.therapist} แล้ว` : `${time(j.start)} กับ ${j.therapist}`}`).join('\n')}`);
    if (!ok) b.refetch();
  };
  const back = () => { setDuplicate(false); setReview(false); };
  const total = `${many ? ` ${b.all.length} คน` : ''}${b.ready ? ` ${baht(sum(b.results, (r) => r.price))}` : ''}`;

  if (review) return (
    <Modal sub={walkin ? 'Walk-in' : 'ลงคิวล่วงหน้า'} title="ตรวจสอบก่อนบันทึก"
      foot={<>
        <Button icon="edit" className="max-sm:flex-1" onClick={back}>กลับไปแก้ไข</Button>
        {/* detail > 1 คือการแตะซ้ำที่ติดมาจากปุ่มของหน้าก่อน ไม่นับเป็นการยืนยัน */}
        <Button variant="primary" icon="bolt" className="max-sm:flex-1" disabled={!b.ready} onClick={(e) => { if (e.detail < 2) void save(); }}>{duplicate ? 'ยืนยันลงซ้ำ' : walkin ? 'ยืนยันบันทึก Walk-in' : 'ยืนยันลงคิว'}{total}</Button>
      </>}>
      <BookingSummary booking={b} source={source} onEdit={(i) => { if (i < b.group.length) b.editGuest(i); back(); }} />
    </Modal>
  );

  return (
    <Modal size={walkin ? 'l' : undefined} sub={walkin ? 'Walk-in Guest Intake • กรอกคนต่อคน' : 'ลงคิวล่วงหน้า • ข้อมูลสุขภาพถามตอนเช็คอิน'} title={`${walkin ? 'ลงทะเบียนลูกค้า Walk-in' : 'ลงคิวให้ลูกค้า'}${many ? ` คนที่ ${b.all.length}` : ''}`}
      foot={<>
        {mine && !mine.error && <p className="sm:hidden w-full text-label-lg text-primary">{mine.therapist} • {mine.bed} • {time(mine.start)}–{time(mine.end)}</p>}
        {b.all.length < 8 && <Button icon="group_add" onClick={() => { if (hasName() && healthDone([g])) { b.addGuest(); nameInput.current?.focus(); } }}>ลูกค้าที่มาพร้อมกัน</Button>}
        <Button variant="primary" icon="bolt" className="max-sm:flex-1" disabled={!b.ready} onClick={() => { if (hasName() && healthDone(b.all)) setReview(true); }}>ตรวจสอบก่อนบันทึก{total}</Button>
      </>}>
      <div className={`grid ${walkin ? 'md:grid-cols-2' : ''} gap-4`}>
        <div className="grid grid-cols-2 gap-3 content-start">
          <div className="col-span-2 flex flex-col gap-1.5">
            <Field label="ชื่อลูกค้า" required><input ref={nameInput} value={g.customer} onChange={(e) => b.update({ customer: e.target.value, known: undefined })} maxLength={120} autoComplete="off" placeholder="เช่น คุณสมหวัง" /></Field>
            {g.known ? <KnownCustomer customer={g.known} /> : <CustomerSuggest text={g.customer} onPick={b.pickCustomer} />}
          </div>
          <PhoneField value={g.phone} onChange={(phone) => b.update({ phone })} />
          <Field label="เพศลูกค้า"><Select value={g.gender} onChange={(e) => b.update({ gender: e.target.value as Gender, acceptMale: false })} options={[['F', 'หญิง (หมอหญิงก่อน)'], ['M', 'ชาย'], ['O', 'อื่นๆ']]} /></Field>
          {!g.known && g.phone.trim().length >= 3 && <div className="col-span-2 empty:hidden"><CustomerSuggest text={g.phone} onPick={b.pickCustomer} /></div>}
          {!walkin && <Field label="วันที่" required className="col-span-2"><input type="date" min={d.today} value={b.day} onChange={(e) => e.target.value && b.setDay(e.target.value)} /></Field>}
          <div className="col-span-2"><ServicePicker services={d.services} value={g.serviceId} fallback="โปรแกรมที่เลือกไว้ปิดขายแล้ว เลือกใหม่" onChange={(s) => b.update({ serviceId: s.id, bedId: undefined })} /></div>
          <TimeField label="เวลาเริ่ม" required className="col-span-2" value={g.start} onChange={b.setStart} min={b.day === d.today ? Math.max(OPEN, d.clock) : OPEN} max={CLOSE - (service?.minutes ?? 60)} now={walkin && d.clock >= OPEN ? d.clock : undefined} />
          <Field label="หมอนวด" className="max-sm:col-span-2"><Select value={g.therapistId ?? ''} onChange={(e) => b.update({ therapistId: e.target.value || undefined })} options={therapistOptions} /></Field>
          <Field label="จุดบริการ" className="max-sm:col-span-2"><Select value={g.bedId ?? ''} onChange={(e) => b.update({ bedId: e.target.value || undefined })} options={bedOptions} /></Field>
          <Field label="หมายเหตุ" className="col-span-2"><input value={g.note} onChange={(e) => b.update({ note: e.target.value })} maxLength={300} placeholder="เช่น ขอเน้นสะบักขวา" /></Field>
        </div>
        <div className="flex flex-col gap-4">{walkin && <HealthForm key={b.group.length} value={g.health} onChange={(health) => b.update({ health })} />}<PlanPanel booking={b} /></div>
      </div>
    </Modal>
  );
}

const KnownCustomer = ({ customer: c }: { customer: Customer }) => (
  <div className="flex flex-col items-start gap-1.5"><p className="flex items-center gap-1.5 text-label-sm text-tertiary"><Icon name="verified" className="text-[16px]" /><span>ลูกค้าเดิม{c.visits > 0 && ` เคยนวด ${c.visits} ครั้ง`}{c.last && ` ล่าสุด ${shortDate(c.last.day)} ${c.last.service} กับ ${c.last.therapist}`} • {c.tier}{c.courses.map((k) => ` • ${k.package} เหลือ ${k.remaining}`)}</span></p><CourseTag courses={c.courses} /></div>
);

/** เตือนเบอร์ไม่ครบหลังออกจากช่อง ไม่เตือนระหว่างพิมพ์ */
function PhoneField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Field label="เบอร์ / Line"><input value={value} onChange={(e) => onChange(e.target.value)} maxLength={60} autoComplete="off" placeholder="ไม่บังคับ" className="peer" />
      {isPartialPhone(value) && <span className="text-label-sm text-error peer-focus:hidden">เบอร์ไม่ครบ ตรวจอีกครั้ง</span>}</Field>
  );
}
