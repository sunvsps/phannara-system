import { useQuery } from '@tanstack/react-query';
import type { FormEvent } from 'react';
import { ConfirmDialog, Modal } from '../../components/Modal';
import { Button, Field, RadioTile } from '../../components/ui';
import { useNotice } from '../../context/NoticeContext';
import { useAction } from '../../hooks/useAction';
import { useForm } from '../../hooks/useForm';
import { api, get } from '../../lib/api';
import { EXPENSE_CATEGORIES, PAY_ICON, SALARY } from '../../lib/constants';
import { focusField } from '../../lib/focusField';
import { baht, monthYear, shortDate } from '../../lib/format';
import type { Expense, Staff } from '../../types';

const PAID_BY = [['cash', 'เงินสด'], ['promptpay', 'โอน'], ['card', 'บัตร']] as const;

export function ExpenseDialog({ day, expense: x }: { day: string; expense?: Expense }) {
  const act = useAction();
  const { notify } = useNotice();
  const f = useForm({ category: x?.category ?? '', amount: x ? String(x.amount) : '', title: x?.title ?? '', method: x?.method ?? '' } as Record<'category' | 'amount' | 'title' | 'method', string>);
  const v = f.values;
  const wrong = (field: string, text: string) => { notify(text, 'bad'); focusField(field); };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!v.category) return wrong('category', 'เลือกหมวดก่อน');
    if (!(Number(v.amount) > 0)) return wrong('amount', 'ใส่จำนวนเงินก่อน');
    if (!v.method) return wrong('method', 'เลือกว่าจ่ายด้วยอะไร');
    const body = { title: v.title.trim() || v.category, category: v.category, amount: Number(v.amount), method: v.method };
    act(() => (x ? api('PUT', `/expenses/${x.id}`, body) : api('POST', '/expenses', { ...body, day })), `${x ? 'แก้รายจ่ายแล้ว' : 'บันทึกรายจ่ายแล้ว'}\n${body.title} ${baht(body.amount)}`);
  };
  const known = EXPENSE_CATEGORIES.find((c) => c.name === v.category), amount = Number(v.amount);
  // หมวดเก่าที่ไม่มีในรายการแล้ว ยังต้องแก้รายจ่ายนั้นได้
  const categories = x && !EXPENSE_CATEGORIES.some((c) => c.name === x.category) ? [...EXPENSE_CATEGORIES, { name: x.category, icon: 'receipt_long' }] : EXPENSE_CATEGORIES;
  const staff = useQuery({ queryKey: ['staff'], queryFn: () => get<Staff>('/staff'), enabled: v.category === SALARY });
  const salaries = (staff.data?.users ?? []).filter((u) => u.active && u.role === 'reception').map((u) => ({ id: u.id, name: u.name || u.username, title: `เงินเดือน ${u.name || u.username} ${monthYear(day)}` }));
  // เปลี่ยนหมวดแล้ว ข้อความที่ปุ่มชื่อใส่ให้ต้องไม่ค้าง ส่วนที่พิมพ์เองเก็บไว้
  const pickCategory = (category: string) => f.set({ category, ...(salaries.some((s) => s.title === v.title) && { title: '' }) });
  return (
    <Modal sub={shortDate(day)} title={x ? 'แก้รายจ่าย' : 'บันทึกรายจ่าย'} size="s" foot={<Button type="submit" form="expense" variant="primary" icon="check" className="w-full !min-h-[52px] !text-[16px]">{amount > 0 ? `บันทึก ${baht(amount)}` : 'บันทึก'}</Button>}>
      <form id="expense" onSubmit={submit} className="flex flex-col gap-5">
        <fieldset><legend className="text-label-lg mb-2">จ่ายค่าอะไร</legend><div className="grid grid-cols-6 gap-2">{categories.map((c, i) => <RadioTile key={c.name} name="category" icon={c.icon} checked={v.category === c.name} onSelect={() => pickCategory(c.name)} className={i > 2 && categories.length === 5 ? 'col-span-3' : 'col-span-2'}>{c.name}</RadioTile>)}</div>
          {v.category === SALARY && salaries.length > 0 && <div role="group" aria-label="จ่ายให้ใคร" className="mt-3 flex flex-wrap items-center gap-2"><span className="text-label-lg mr-1">จ่ายให้</span>{salaries.map((s) => <Button key={s.id} small className="min-w-[64px]" active={v.title === s.title} onClick={() => f.set({ title: s.title })}>{s.name}</Button>)}</div>}</fieldset>
        <label className="amount"><span className="text-label-lg">จำนวนเงิน (บาท)</span><span className="flex items-center gap-2"><span aria-hidden="true" className="font-mono text-[30px] leading-none text-secondary">฿</span><input {...f.bind('amount')} type="number" inputMode="numeric" min={1} step={1} placeholder="0" /></span></label>
        <fieldset><legend className="text-label-lg mb-2">จ่ายด้วย{v.method === 'cash' && <span className="mut"> • หักจากเงินสดในลิ้นชัก</span>}</legend><div className="grid grid-cols-3 gap-2">{PAID_BY.map(([k, n]) => <RadioTile key={k} row name="method" icon={PAY_ICON[k]} checked={v.method === k} onSelect={() => f.set({ method: k })}>{n}</RadioTile>)}</div></fieldset>
        <Field label="รายละเอียด (ไม่ใส่ก็ได้)"><input {...f.bind('title')} maxLength={200} placeholder={known ? `เช่น ${known.example}` : 'จดกันลืม'} /></Field>
      </form>
    </Modal>
  );
}

/** ลบรายจ่ายหรือการจ่ายค่ามือ */
export function DeleteEntryDialog({ kind, id, label, amount }: { kind: 'expenses' | 'payouts'; id: string; label: string; amount: number }) {
  const act = useAction();
  return <ConfirmDialog title="ลบรายการนี้ไหม" confirm="ลบรายการ" danger onConfirm={() => act(() => api('DELETE', `/${kind}/${id}`), `ลบรายการแล้ว\n${label} ${baht(amount)}`)}>{label} {baht(amount)}</ConfirmDialog>;
}
