import { useState, type FormEvent } from 'react';
import { Modal } from '../../components/Modal';
import { Button, Field, Icon, RadioCard } from '../../components/ui';
import { useDialog } from '../../context/DialogContext';
import { useNotice } from '../../context/NoticeContext';
import { useAction } from '../../hooks/useAction';
import { useForm } from '../../hooks/useForm';
import { api } from '../../lib/api';
import { BED_LABEL, KIND_LABEL } from '../../lib/constants';
import { focusField } from '../../lib/focusField';
import { splitName } from '../../lib/jobs';
import type { Kind, Program } from '../../types';

const KINDS = Object.keys(KIND_LABEL) as Kind[];
interface Row { key: number; minutes: string; price: string }

/** เพิ่มหรือแก้โปรแกรมนวด พร้อมเวลาและราคาทุกแบบในหน้าต่างเดียว */
export function ProgramDialog({ program: p }: { program?: Program }) {
  const act = useAction();
  const { notify } = useNotice();
  const { touch } = useDialog();
  const name = p && splitName(p.name);
  const f = useForm({ thai: name?.thai ?? '', english: name?.english ?? '' });
  const [kind, setKind] = useState<Kind>(p?.kind ?? 'thai');
  const [rows, setRows] = useState<Row[]>(() => p?.options.map((o, key) => ({ key, minutes: String(o.minutes), price: String(o.price) })) ?? [{ key: 0, minutes: '60', price: '' }]);
  const edit = (key: number, patch: Partial<Row>) => setRows(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const clean = (s: string) => s.trim().replace(/\s+/g, ' ');
    const thai = clean(f.values.thai), english = clean(f.values.english), full = clean(`${english} ${thai}`), back = splitName(full);
    // หน้าลงคิวแยกสองภาษาด้วยตัวอักษรไทยตัวแรก
    if (back.thai !== thai || back.english !== english) { notify('ชื่อไทยต้องขึ้นต้นด้วยตัวอักษรไทย และชื่ออังกฤษต้องไม่มีตัวอักษรไทย', 'bad'); return focusField(/^[ก-๙]/.test(thai) ? 'english' : 'thai'); }
    const twice = rows.find((r, i) => rows.findIndex((x) => Number(x.minutes) === Number(r.minutes)) !== i);
    if (twice) { notify('มีเวลาซ้ำกัน', 'bad'); return focusField(`minutes-${twice.key}`); }
    act(() => api(p ? 'PUT' : 'POST', `/programs${p ? `/${p.id}` : ''}`, { name: full, kind, options: rows.map((r) => ({ minutes: Number(r.minutes), price: Number(r.price) })) }), `${p ? 'บันทึกโปรแกรมแล้ว' : 'เพิ่มโปรแกรมแล้ว'}\n${full}`);
  };
  return (
    <Modal sub="โปรแกรม & ราคา" title={p ? 'แก้ไขโปรแกรม' : 'เพิ่มโปรแกรม'} size="s" foot={<Button type="submit" form="program" variant="primary" icon="save" className="w-full">บันทึก</Button>}>
      <form id="program" onSubmit={submit} className="flex flex-col gap-4">
        <Field label="ชื่อไทย" required><input {...f.bind('thai')} maxLength={60} required autoComplete="off" placeholder="เช่น นวดหินร้อน" /></Field>
        <Field label="ชื่ออังกฤษ (ไม่ใส่ก็ได้)"><input {...f.bind('english')} maxLength={59} autoComplete="off" placeholder="เช่น Hot Stone" /></Field>
        <fieldset><legend className="text-label-lg mb-2">ใช้จุดบริการแบบไหน</legend><div className="grid gap-2 sm:grid-cols-3">{KINDS.map((k) => <RadioCard key={k} name="kind" checked={kind === k} onSelect={() => setKind(k)}>{BED_LABEL[k]}</RadioCard>)}</div></fieldset>
        <fieldset className="flex flex-col gap-2"><legend className="text-label-lg mb-2">เวลาและราคา <b className="text-error">*</b></legend>
          <div className="grid grid-cols-[1fr_1fr_44px] gap-2 mut" aria-hidden="true"><span>นาที</span><span>ราคา (บาท)</span></div>
          {rows.map((r, i) => (
            <div key={r.key} className="grid grid-cols-[1fr_1fr_44px] gap-2 items-center">
              <input type="number" inputMode="numeric" min={5} max={600} step={1} required data-field={`minutes-${r.key}`} aria-label={`นาที แบบที่ ${i + 1}`} className="font-mono" value={r.minutes} onChange={(e) => edit(r.key, { minutes: e.target.value })} />
              <input type="number" inputMode="numeric" min={1} max={10000000} step={1} required aria-label={`ราคา แบบที่ ${i + 1}`} className="font-mono" value={r.price} onChange={(e) => edit(r.key, { price: e.target.value })} />
              <button type="button" aria-label={`ลบแบบที่ ${i + 1}`} disabled={rows.length === 1} onClick={() => { touch(); setRows(rows.filter((x) => x.key !== r.key)); }} className="btn red !px-0"><Icon name="delete" /></button>
            </div>))}
          {rows.length < 12 && <Button icon="add" onClick={() => setRows([...rows, { key: Math.max(...rows.map((r) => r.key)) + 1, minutes: '', price: '' }])}>เพิ่มเวลา</Button>}
        </fieldset>
      </form>
      <p className="gold p-3 text-body-md">ใช้กับคิวที่ลงหลังจากนี้ คิวที่ลงไว้แล้วและบัญชีย้อนหลังใช้ชื่อและราคาเดิม</p>
    </Modal>
  );
}
