import { useState, type FormEvent } from 'react';
import { Modal } from '../../components/Modal';
import { Button, Checkbox, Field, Select, type Option } from '../../components/ui';
import { useNotice } from '../../context/NoticeContext';
import { useAction } from '../../hooks/useAction';
import { useForm } from '../../hooks/useForm';
import { api } from '../../lib/api';
import { CLOSE, KIND_LABEL, OPEN, TIERS } from '../../lib/constants';
import { focusField } from '../../lib/focusField';
import { numberOrNull, time } from '../../lib/format';
import type { Kind, Promotion } from '../../types';

const KINDS = Object.keys(KIND_LABEL) as Kind[];
const TIMES: Option[] = [['', 'ทั้งวัน'], ...Array.from({ length: (CLOSE - OPEN) / 30 + 1 }, (_, i): Option => [OPEN + i * 30, time(OPEN + i * 30)])];

export function PromotionDialog({ promotion: p }: { promotion?: Promotion }) {
  const act = useAction();
  const { notify } = useNotice();
  const [kinds, setKinds] = useState<Kind[]>(p?.kinds ?? KINDS);
  const f = useForm({ name: p?.name ?? '', detail: p?.detail ?? '', pct: String(p?.pct ?? 10), tier: p?.tier ?? '', from: String(p?.from_min ?? ''), to: String(p?.to_min ?? '') });
  const v = f.values;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!kinds.length) { notify('เลือกโปรแกรมอย่างน้อย 1 อย่าง', 'bad'); return focusField('kinds'); }
    act(() => api(p ? 'PUT' : 'POST', `/promotions${p ? `/${p.id}` : ''}`, { name: v.name, detail: v.detail, pct: Number(v.pct), tier: v.tier || null, fromMin: numberOrNull(v.from), toMin: numberOrNull(v.to), kinds: kinds.length === KINDS.length ? null : kinds }), `บันทึกโปรโมชั่นแล้ว\n${v.name}`);
  };
  return (
    <Modal sub="โปรโมชั่น & คูปองร้าน" title={p ? 'แก้ไขโปรโมชั่น' : 'เพิ่มโปรโมชั่น'} size="s" foot={<Button type="submit" form="promotion" variant="primary">บันทึก</Button>}>
      <form id="promotion" onSubmit={submit} className="grid grid-cols-2 gap-3">
        <Field label="ชื่อโปรโมชั่น" required className="col-span-2"><input {...f.bind('name')} maxLength={120} required /></Field>
        <Field label="รายละเอียด" className="col-span-2"><input {...f.bind('detail')} maxLength={300} /></Field>
        <Field label="ส่วนลด (%)" required><input {...f.bind('pct')} type="number" inputMode="numeric" min={1} max={100} required /></Field>
        <Field label="ใช้ได้กับ"><Select {...f.bind('tier')} options={[['', 'ลูกค้าทุกคน'], ...TIERS.map((t): Option => [t, t])]} /></Field>
        <Field label="ตั้งแต่เวลา"><Select {...f.bind('from')} options={TIMES} /></Field><Field label="ถึงเวลา"><Select {...f.bind('to')} options={TIMES} /></Field>
        <fieldset data-field="kinds" className="col-span-2"><legend className="text-label-lg">โปรแกรมที่ใช้ได้</legend><div className="flex flex-wrap gap-x-4">{KINDS.map((k) => <Checkbox key={k} checked={kinds.includes(k)} onChange={(on) => setKinds(KINDS.filter((x) => (x === k ? on : kinds.includes(x))))}>{KIND_LABEL[k]}</Checkbox>)}</div></fieldset>
      </form>
    </Modal>
  );
}
