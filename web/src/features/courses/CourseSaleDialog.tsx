import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { ChosenCustomer, CHOOSE_CUSTOMER, CustomerPicker, useSimilarCheck } from '../../components/CustomerPicker';
import { Modal } from '../../components/Modal';
import { ServicePicker } from '../../components/ServicePicker';
import { Button, Field, Select, type Option } from '../../components/ui';
import { useDay } from '../../context/DayContext';
import { useNotice } from '../../context/NoticeContext';
import { useAction } from '../../hooks/useAction';
import { useForm } from '../../hooks/useForm';
import { api, get } from '../../lib/api';
import { METHOD_LABEL, TIERS } from '../../lib/constants';
import { focusField } from '../../lib/focusField';
import { addDays, baht } from '../../lib/format';
import type { Courses, Service } from '../../types';

interface Buyer { id: string; name: string; phone: string; tier: string }
export const useCourses = () => useQuery({ queryKey: ['courses'], queryFn: () => get<Courses>('/courses') });

/** ขายคอร์สใหม่ หรือบันทึกคอร์สเดิมก่อนใช้ระบบ */
export function CourseSaleDialog({ customer }: { customer?: Buyer }) {
  const { today, services } = useDay();
  const act = useAction();
  const bonuses = useCourses().data?.promotions.filter((p) => p.type === 'bonus' && p.active) ?? [];
  const [buyer, setBuyer] = useState(customer);
  const [isNew, setIsNew] = useState(false);
  const { notify } = useNotice();
  const f = useForm({ name: '', phone: '', tier: customer?.tier ?? 'Gold Member', total: '10', expires: addDays(today, 365), promotion: '', method: 'cash', used: '0' });
  const [service, setService] = useState<Service>();
  const [ownPrice, setOwnPrice] = useState<string | null>(null); // null = ใช้ราคาตามเมนู
  const v = f.values, existing = v.method === 'before';
  // ราคาตามเมนูจนกว่าจะพิมพ์เอง เลือกโปรแกรมใหม่แล้วกลับไปใช้ราคาเมนู
  const full = service ? service.price * Number(v.total) : 0, price = ownPrice ?? (full ? String(full) : '');
  const checkSimilar = useSimilarCheck([v, service?.id, price, buyer?.id, isNew]);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const similar = buyer || isNew ? 'none' : await checkSimilar(v.name);
    if (similar === 'stop') return;
    if (similar === 'found') { notify(CHOOSE_CUSTOMER, 'bad'); (document.activeElement as HTMLElement | null)?.blur(); return focusField('name'); }
    if (!service) { notify('เลือกโปรแกรมของคอร์ส', 'bad'); return focusField('service'); }
    act(() => api<{ total: number }>('POST', '/courses', {
      ...(buyer ? { customerId: buyer.id } : { customer: v.name, phone: v.phone }), tier: v.tier, serviceId: service.id, total: Number(v.total), price: Number(price), expires: v.expires, method: v.method,
      ...(v.promotion && { promotionId: v.promotion }), ...(existing && { used: Number(v.used || 0) }),
    }), (r) => `สร้างคอร์สแล้ว\n${buyer?.name ?? v.name} • ${service.name} ${service.minutes} นาที • ${r.total} ครั้ง`);
  };
  return (
    <Modal sub="สร้างคอร์สใหม่ให้ลูกค้า • Create Course" title="ขายคอร์ส" foot={<Button type="submit" form="course" variant="primary" icon="add_card" className="max-sm:w-full">สร้างคอร์สใหม่ทันที</Button>}>
      <form id="course" onSubmit={submit} className="grid sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2">{buyer || isNew
          ? <ChosenCustomer name={buyer?.name ?? v.name} isNew={isNew} detail={buyer?.phone} onChange={customer ? undefined : () => { setBuyer(undefined); setIsNew(false); }} />
          : <CustomerPicker text={v.name} onPick={(c) => { setBuyer(c); f.set({ name: '', phone: '', tier: c.tier }); }} onNew={() => setIsNew(true)}>
            <Field label="ชื่อลูกค้า" required><input {...f.bind('name')} maxLength={120} required autoComplete="off" placeholder="พิมพ์ชื่อหรือเบอร์เพื่อค้นหาลูกค้าเดิม" /></Field></CustomerPicker>}</div>
        {!buyer && <Field label="เบอร์ / Line"><input {...f.bind('phone')} maxLength={60} /></Field>}
        <Field label="ระดับสมาชิก" className={buyer && 'sm:col-span-2'}><Select {...f.bind('tier')} options={TIERS.map((t): Option => [t, t])} /></Field>
        <div data-field="service" className="sm:col-span-2"><ServicePicker services={services} value={service?.id} onChange={(s) => { setService(s); setOwnPrice(null); }} fallback="เลือกโปรแกรมก่อน แล้วเลือกเวลา คอร์สจะตัดได้เฉพาะโปรแกรมและเวลานี้" /></div>
        <Field label="จำนวนครั้งที่ซื้อ" required><input {...f.bind('total')} type="number" inputMode="numeric" min={1} max={100} required /></Field>
        <Field label="ราคาคอร์ส (บาท)" required><input name="price" autoComplete="off" value={price} onChange={(e) => setOwnPrice(e.target.value)} type="number" inputMode="numeric" min={0} step={1} required /></Field>
        {service && full > 0 && <p className="mut sm:col-span-2">ราคาเมนู {baht(service.price)} × {v.total} ครั้ง = {baht(full)}{price !== '' && Number(price) < full && ` • ลดให้ลูกค้า ${baht(full - Number(price))}`}</p>}
        <Field label="วันหมดอายุ" required><input {...f.bind('expires')} type="date" min={today} required /></Field>
        <Field label="โปรโมชั่น"><Select {...f.bind('promotion')} options={[['', 'ไม่ใช้'], ...bonuses.map((p): Option => [p.id, p.name])]} /></Field>
        <Field label="รับชำระทาง" required><Select {...f.bind('method')} options={[...Object.entries(METHOD_LABEL), ['before', 'คอร์สเดิมก่อนใช้ระบบ (ไม่นับรายรับ)']]} /></Field>
        {existing && <Field label="ใช้ไปแล้วกี่ครั้ง"><input {...f.bind('used')} type="number" inputMode="numeric" min={0} max={99} /></Field>}
      </form>
      <p className="mut">เงินค่าคอร์สนับเป็นรายรับของวันนี้ทันที วันที่ลูกค้ามาใช้จะไม่มีรายรับซ้ำ แต่หมอนวดยังได้ค่ามือ 40% ของราคาคอร์สต่อครั้ง</p>
    </Modal>
  );
}
