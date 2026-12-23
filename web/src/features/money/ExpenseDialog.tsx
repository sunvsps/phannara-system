import type { FormEvent } from 'react';
import { ConfirmDialog, Modal } from '../../components/Modal';
import { Button, Field, RadioCard } from '../../components/ui';
import { useNotice } from '../../context/NoticeContext';
import { useAction } from '../../hooks/useAction';
import { useForm } from '../../hooks/useForm';
import { api } from '../../lib/api';
import { EXPENSE_CATEGORIES } from '../../lib/constants';
import { baht, shortDate } from '../../lib/format';
import type { Expense } from '../../types';

const PAID_BY = [['cash', 'เงินสด'], ['promptpay', 'โอน'], ['card', 'บัตร']];

export function ExpenseDialog({ day, expense: x }: { day: string; expense?: Expense }) {
  const act = useAction();
  const { notify } = useNotice();
  const f = useForm({ category: x?.category ?? '', amount: x ? String(x.amount) : '', title: x?.title ?? '', method: x?.method ?? '' } as Record<'category' | 'amount' | 'title' | 'method', string>);
  const v = f.values;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!v.category) return notify('เลือกหมวดก่อน', true);
    if (!(Number(v.amount) > 0)) return notify('ใส่จำนวนเงินก่อน', true);
    if (!v.method) return notify('เลือกว่าจ่ายด้วยอะไร', true);
    const body = { title: v.title.trim() || v.category, category: v.category, amount: Number(v.amount), method: v.method };
    act(() => (x ? api('PUT', `/expenses/${x.id}`, body) : api('POST', '/expenses', { ...body, day })), `บันทึกรายจ่าย ${baht(body.amount)} แล้ว`);
  };
  return (
    <Modal sub={x ? 'แก้รายจ่าย' : `บันทึกรายจ่าย ${shortDate(day)}`} title="จ่ายเงินค่าอะไร" size="s" foot={<Button type="submit" form="expense" variant="primary" icon="save" className="w-full">บันทึก</Button>}>
      <form id="expense" onSubmit={submit} className="flex flex-col gap-4">
        <fieldset><legend className="text-label-lg mb-2">หมวด <b className="text-error">*</b></legend><div className="grid grid-cols-2 gap-2">{[...new Set([...EXPENSE_CATEGORIES, ...(x ? [x.category] : [])])].map((c) => <RadioCard key={c} name="category" checked={v.category === c} onSelect={() => f.set({ category: c })}>{c}</RadioCard>)}</div></fieldset>
        <Field label="จำนวนเงิน (บาท)" required><input {...f.bind('amount')} type="number" inputMode="numeric" min={1} step={1} placeholder="0" className="!text-[24px]" /></Field>
        <Field label="รายละเอียด (ไม่ใส่ก็ได้)"><input {...f.bind('title')} maxLength={200} placeholder="เช่น ลูกประคบ 10 ลูก" /></Field>
        <fieldset><legend className="text-label-lg mb-2">จ่ายโดย <b className="text-error">*</b></legend><div className="grid grid-cols-3 gap-2">{PAID_BY.map(([k, n]) => <RadioCard key={k} name="method" checked={v.method === k} onSelect={() => f.set({ method: k })}>{n}</RadioCard>)}</div></fieldset>
      </form>
    </Modal>
  );
}

/** ลบรายจ่ายหรือการจ่ายค่ามือ */
export function DeleteEntryDialog({ kind, id, label, amount }: { kind: 'expenses' | 'payouts'; id: number; label: string; amount: number }) {
  const act = useAction();
  return <ConfirmDialog title="ลบรายการนี้ไหม" confirm="ลบรายการ" danger onConfirm={() => act(() => api('DELETE', `/${kind}/${id}`), 'ลบรายการแล้ว')}>{label} {baht(amount)}</ConfirmDialog>;
}
