import { useState, type FormEvent } from 'react';
import { HealthForm } from '../../components/Health';
import { Modal } from '../../components/Modal';
import { Button, Field, Select, type Option } from '../../components/ui';
import { useNotice } from '../../context/NoticeContext';
import { useAction } from '../../hooks/useAction';
import { useForm } from '../../hooks/useForm';
import { api } from '../../lib/api';
import { GENDER_LABEL, TIERS } from '../../lib/constants';
import { focusField } from '../../lib/focusField';
import { numberOrNull } from '../../lib/format';
import { healthProblem, sameHealth, toDraft, toHealth } from '../../lib/health';
import type { Customer } from '../../types';

type Editable = Pick<Customer, 'id' | 'name' | 'phone' | 'gender' | 'age' | 'country' | 'tier' | 'notes' | 'health'>;

export function CustomerFormDialog({ customer: c }: { customer?: Editable }) {
  const act = useAction();
  const { notify } = useNotice();
  const [before] = useState(() => toDraft(c?.health));
  const [health, setHealth] = useState(before);
  const f = useForm({ name: c?.name ?? '', phone: c?.phone ?? '', gender: c?.gender ?? 'F', age: String(c?.age ?? ''), country: c?.country ?? '', tier: c?.tier ?? TIERS[0], notes: c?.notes ?? '' });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const problem = sameHealth(health, before) ? null : healthProblem(health);
    if (problem) { notify(problem, 'bad'); return focusField('health'); }
    act(() => api(c ? 'PUT' : 'POST', `/customers${c ? `/${c.id}` : ''}`, { ...f.values, age: numberOrNull(f.values.age), ...(health.flag === null ? { health: null } : !sameHealth(health, before) || before.flag === null ? { health: toHealth(health) } : {}) }), `${c ? 'บันทึกข้อมูลลูกค้าแล้ว' : 'เพิ่มลูกค้าแล้ว'}\n${f.values.name}`);
  };
  return (
    <Modal sub={c ? 'แก้ไขข้อมูลลูกค้า (Admin)' : 'เพิ่มลูกค้าใหม่'} title={c?.name || 'ลูกค้าใหม่'} foot={<Button type="submit" form="customer" variant="primary" icon="save" className="max-sm:w-full">บันทึก</Button>}>
      <form id="customer" onSubmit={submit} className="flex flex-col gap-4"><section className="sec !grid sm:grid-cols-2">
        <Field label="ชื่อลูกค้า" required><input {...f.bind('name')} maxLength={120} required /></Field>
        <Field label="เบอร์ / Line / WhatsApp"><input {...f.bind('phone')} maxLength={60} /></Field>
        <div className="grid grid-cols-2 gap-2"><Field label="เพศ"><Select {...f.bind('gender')} options={Object.entries(GENDER_LABEL)} /></Field><Field label="อายุ"><input {...f.bind('age')} type="number" inputMode="numeric" min={1} max={120} /></Field></div>
        <Field label="ประเทศ"><input {...f.bind('country')} maxLength={60} placeholder="เช่น Thailand" /></Field>
        <Field label="ระดับสมาชิก" className="sm:col-span-2"><Select {...f.bind('tier')} options={TIERS.map((t): Option => [t, t])} /></Field>
        <Field label="ความชอบส่วนตัว / หมายเหตุ" className="sm:col-span-2"><textarea {...f.bind('notes')} rows={2} maxLength={500} placeholder="เช่น ชอบน้ำหนักมือกลาง ขอห้องเงียบ" /></Field></section>
        <HealthForm value={health} onChange={setHealth} required={false} /></form>
    </Modal>
  );
}
