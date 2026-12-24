import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { CustomerSuggest } from '../../components/CustomerSuggest';
import { Modal } from '../../components/Modal';
import { Button, Field, Icon, Select, type Option } from '../../components/ui';
import { useDay } from '../../context/DayContext';
import { useAction } from '../../hooks/useAction';
import { useForm } from '../../hooks/useForm';
import { api, get } from '../../lib/api';
import { METHOD_LABEL, TIERS } from '../../lib/constants';
import { addDays } from '../../lib/format';
import type { Courses } from '../../types';

interface Buyer { id: string; name: string; phone: string; tier: string }
export const useCourses = () => useQuery({ queryKey: ['courses'], queryFn: () => get<Courses>('/courses') });

/** ขายคอร์สใหม่ หรือบันทึกคอร์สเดิมก่อนใช้ระบบ */
export function CourseSaleDialog({ customer }: { customer?: Buyer }) {
  const { today } = useDay();
  const act = useAction();
  const bonuses = useCourses().data?.promotions.filter((p) => p.type === 'bonus' && p.active) ?? [];
  const [buyer, setBuyer] = useState(customer);
  const f = useForm({ name: '', phone: '', tier: customer?.tier ?? 'Gold Member', package: '', total: '10', price: '', expires: addDays(today, 365), promotion: '', method: 'cash', used: '0' });
  const v = f.values, existing = v.method === 'before';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    act(() => api<{ total: number }>('POST', '/courses', {
      ...(buyer ? { customerId: buyer.id } : { customer: v.name, phone: v.phone }), tier: v.tier, package: v.package, total: Number(v.total), price: Number(v.price), expires: v.expires, method: v.method,
      ...(v.promotion && { promotionId: v.promotion }), ...(existing && { used: Number(v.used || 0) }),
    }), (r) => `สร้างคอร์สแล้ว\n${buyer?.name ?? v.name} • ${v.package} • ${r.total} ครั้ง`);
  };
  return (
    <Modal sub="สร้างคอร์สใหม่ให้ลูกค้า • Create Course" title="ขายคอร์ส" foot={<Button type="submit" form="course" variant="primary" icon="add_card" className="max-sm:w-full">สร้างคอร์สใหม่ทันที</Button>}>
      <form id="course" onSubmit={submit} className="grid sm:grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5 sm:col-span-2">{buyer
          ? <div className="opt"><Icon name="person" className="text-secondary" /><span>{buyer.name} <span className="mut">{buyer.phone}</span></span>{!customer && <Button small className="ml-auto" onClick={() => setBuyer(undefined)}>เปลี่ยน</Button>}</div>
          : <><Field label="ชื่อลูกค้า" required><input {...f.bind('name')} maxLength={120} required autoComplete="off" placeholder="พิมพ์ชื่อหรือเบอร์เพื่อค้นหาลูกค้าเดิม" /></Field><CustomerSuggest text={v.name} limit={5} onPick={(c) => { setBuyer(c); f.set({ tier: c.tier }); }} /></>}</div>
        {!buyer && <Field label="เบอร์ / Line"><input {...f.bind('phone')} maxLength={60} /></Field>}
        <Field label="ระดับสมาชิก" className={buyer && 'sm:col-span-2'}><Select {...f.bind('tier')} options={TIERS.map((t): Option => [t, t])} /></Field>
        <Field label="ชื่อคอร์ส" required className="sm:col-span-2"><input {...f.bind('package')} maxLength={160} required placeholder="เช่น นวดไทย 60 นาที 10 ครั้ง" /></Field>
        <Field label="จำนวนครั้งที่ซื้อ" required><input {...f.bind('total')} type="number" inputMode="numeric" min={1} max={100} required /></Field>
        <Field label="ราคาคอร์ส (บาท)" required><input {...f.bind('price')} type="number" inputMode="numeric" min={0} step={1} required /></Field>
        <Field label="วันหมดอายุ" required><input {...f.bind('expires')} type="date" min={today} required /></Field>
        <Field label="โปรโมชั่น"><Select {...f.bind('promotion')} options={[['', 'ไม่ใช้'], ...bonuses.map((p): Option => [p.id, p.name])]} /></Field>
        <Field label="รับชำระทาง" required><Select {...f.bind('method')} options={[...Object.entries(METHOD_LABEL), ['before', 'คอร์สเดิมก่อนใช้ระบบ (ไม่นับรายรับ)']]} /></Field>
        {existing && <Field label="ใช้ไปแล้วกี่ครั้ง"><input {...f.bind('used')} type="number" inputMode="numeric" min={0} max={99} /></Field>}
      </form>
      <p className="mut">เงินค่าคอร์สนับเป็นรายรับของวันนี้ทันที วันที่ลูกค้ามาใช้จะไม่มีรายรับซ้ำ แต่หมอนวดยังได้ค่ามือ 40% ของราคาคอร์สต่อครั้ง</p>
    </Modal>
  );
}
