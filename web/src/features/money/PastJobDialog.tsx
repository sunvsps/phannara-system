import { useState, type FormEvent } from 'react';
import { ChosenCustomer, CHOOSE_CUSTOMER, CustomerPicker, useSimilarCheck } from '../../components/CustomerPicker';
import { Modal } from '../../components/Modal';
import { ServicePicker } from '../../components/ServicePicker';
import { TimeField } from '../../components/TimeField';
import { Button, Field, RadioCard, Select, type Option } from '../../components/ui';
import { useDay } from '../../context/DayContext';
import { useNotice } from '../../context/NoticeContext';
import { useAction } from '../../hooks/useAction';
import { useForm } from '../../hooks/useForm';
import { api, ApiError } from '../../lib/api';
import { CLOSE, METHOD_LABEL, METHODS, OPEN, PAY_ICON } from '../../lib/constants';
import { focusField } from '../../lib/focusField';
import { baht, shortDate } from '../../lib/format';
import { canUsePromotion, discounted, isToday } from '../../lib/jobs';
import type { Customer, PayMethod, Service } from '../../types';

/** ลงงานที่นวดและเก็บเงินไปแล้วแต่ยังไม่ได้ลงระบบ เช่น ตอนเน็ตล่ม ลงในวันที่กำลังดูอยู่ */
export function PastJobDialog() {
  const d = useDay();
  const [day] = useState(d.day); // วันที่ตอนเปิดหน้าต่าง
  const act = useAction();
  const { notify } = useNotice();
  const [known, setKnown] = useState<Customer>();
  const [isNew, setIsNew] = useState(false);
  const [service, setService] = useState<Service>();
  const [start, setStart] = useState<number | null>(null);
  const [pay, setPay] = useState<{ method: PayMethod | null; course?: string }>({ method: null });
  const [duplicate, setDuplicate] = useState(''); // งานที่ระบบเตือนแล้วว่าซ้ำ กดอีกครั้งโดยไม่แก้อะไร = ตั้งใจ
  const f = useForm({ name: '', phone: '', gender: 'F', therapist: '', promo: '', note: '' });
  const v = f.values, name = known?.name ?? v.name.trim(), byCourse = pay.method === 'course';
  const checkSimilar = useSimilarCheck([v, known?.id, isNew, service?.id, start, pay]);
  const promotions = service && start !== null && !byCourse ? d.promotions.filter((p) => canUsePromotion(p, { tier: known?.tier ?? '', kind: service.kind, start_min: start })) : [];
  const promo = promotions.find((p) => p.id === v.promo);
  const total = service && (byCourse ? 0 : discounted(service.price, promo?.pct ?? 0));
  const last = (isToday(d) ? Math.min(CLOSE, d.clock) : CLOSE) - (service?.minutes ?? 60);
  const key = JSON.stringify([known?.id, name, v.phone, start, service?.id, v.therapist]);
  const wrong = (field: string, text: string) => { notify(text, 'bad'); focusField(field); };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name) return wrong('name', 'ใส่ชื่อลูกค้าก่อน');
    const similar = known || isNew ? 'none' : await checkSimilar(name);
    if (similar === 'stop') return;
    if (similar === 'found') { (document.activeElement as HTMLElement | null)?.blur(); return wrong('name', CHOOSE_CUSTOMER); }
    if (!service) return wrong('service', 'เลือกโปรแกรมก่อน');
    if (start === null) return wrong('เวลาเริ่ม', 'ใส่เวลาเริ่มนวดก่อน');
    if (!v.therapist) return wrong('therapist', 'เลือกหมอนวดก่อน');
    if (!pay.method) return wrong('method', 'เลือกช่องทางรับเงินก่อน');
    await act(() => api<{ net: number; method: PayMethod }>('POST', '/jobs/past', {
      day, customer: name, gender: known?.gender ?? v.gender, ...(known ? { customerId: known.id } : { phone: v.phone }), note: v.note, serviceId: service.id, start, therapistId: v.therapist, method: pay.method,
      ...(byCourse && { courseId: pay.course }), ...(promo && { promotionId: promo.id }), ...(duplicate === key && { allowDuplicate: true }),
    }).catch((x) => { if (x instanceof ApiError && x.code === 'DUPLICATE') setDuplicate(key); throw x; }),
    (r) => `ลงงานวันที่ ${shortDate(day)} แล้ว\n${name} • ${r.method === 'course' ? 'ตัดคอร์ส 1 ครั้ง' : `${baht(r.net)} ${METHOD_LABEL[r.method]}`}`);
  };
  return (
    <Modal sub={`วันที่นวด ${shortDate(day)}`} title="ลงงานย้อนหลัง" foot={<Button type="submit" form="past-job" variant="primary" icon="check" className="w-full !min-h-[52px] !text-[16px]">{duplicate === key ? 'ยืนยันลงซ้ำ' : 'บันทึก'}{total !== undefined && ` ${byCourse ? 'ตัดคอร์ส' : baht(total)}`}</Button>}>
      <form id="past-job" noValidate onSubmit={submit} className="grid grid-cols-2 gap-4">
        <p className="col-span-2 gold p-3 text-body-md">ใช้กับงานที่นวดเสร็จและรับเงินแล้ว แต่ยังไม่ได้ลงระบบ ยอดเงินและค่ามือจะขึ้นในวันที่ {shortDate(day)}</p>
        <div className="col-span-2">{known || isNew
          ? <ChosenCustomer name={name} isNew={isNew} detail={known && [known.phone, known.tier].filter(Boolean).join(' • ')} courses={known?.courses} onChange={() => { setKnown(undefined); setIsNew(false); setPay({ method: null }); f.set({ promo: '' }); }} />
          : <CustomerPicker text={v.name} onPick={(c) => { setKnown(c); f.set({ name: '', phone: '' }); }} onNew={() => setIsNew(true)}>
            <Field label="ชื่อลูกค้า" required><input {...f.bind('name')} maxLength={120} placeholder="พิมพ์ชื่อหรือเบอร์" /></Field></CustomerPicker>}</div>
        {!known && <><Field label="เบอร์ / Line"><input {...f.bind('phone')} maxLength={60} placeholder="ไม่บังคับ" /></Field>
          <Field label="เพศลูกค้า"><Select {...f.bind('gender')} options={[['F', 'หญิง'], ['M', 'ชาย'], ['O', 'อื่นๆ']]} /></Field></>}
        <div data-field="service" className="col-span-2"><ServicePicker services={d.services} value={service?.id} onChange={setService} fallback="เลือกโปรแกรมก่อน แล้วเลือกเวลา" /></div>
        <TimeField label="เวลาเริ่ม" required className="max-sm:col-span-2" value={start} onChange={setStart} min={OPEN} max={Math.max(OPEN, last)} />
        <Field label="หมอนวด" required className="max-sm:col-span-2"><Select {...f.bind('therapist')} options={[['', 'เลือกหมอ'], ...d.therapists.map((t): Option => [t.id, `${t.name} (${t.nick})`])]} /></Field>
        <fieldset data-field="method" className="col-span-2"><legend className="text-label-lg mb-2">รับชำระทาง <b className="text-error">*</b></legend>
          <div className="grid grid-cols-2 gap-2">{METHODS.map((m) => <RadioCard key={m} name="method" icon={PAY_ICON[m]} checked={pay.method === m} onSelect={() => setPay({ method: m })}>{METHOD_LABEL[m]}</RadioCard>)}</div>
          {known && known.courses.length > 0 && <div className="grid gap-2 mt-2">{known.courses.map((c) => <RadioCard key={c.id} name="method" icon={PAY_ICON.course} checked={pay.course === c.id} onSelect={() => setPay({ method: 'course', course: c.id })}>ตัดคอร์ส 1 ครั้ง<br /><span className="mut">{c.package} (เหลือ {c.remaining})</span></RadioCard>)}</div>}</fieldset>
        {promotions.length > 0 && <Field label="โปรโมชั่น / ส่วนลด" className="col-span-2"><Select {...f.bind('promo')} options={[['', 'ไม่ใช้ส่วนลด'], ...promotions.map((p): Option => [p.id, p.name])]} /></Field>}
        <Field label="หมายเหตุ" className="col-span-2"><input {...f.bind('note')} maxLength={300} placeholder="เช่น เน็ตล่ม ลงจากกระดาษ" /></Field>
      </form>
    </Modal>
  );
}
