import { useState, type FormEvent } from 'react';
import { ConfirmDialog, Modal } from '../../components/Modal';
import { Button, Field } from '../../components/ui';
import { useAction } from '../../hooks/useAction';
import { countedOf, countSummary, owedTotal } from '../../lib/accounts';
import { api } from '../../lib/api';
import { METHOD_LABEL, METHODS } from '../../lib/constants';
import { baht, dayMonth } from '../../lib/format';
import type { Accounts } from '../../types';
import { useClosingDraft } from './ClosingDraft';

export function CloseDayDialog({ accounts: a }: { accounts: Accounts }) {
  const { counts } = useClosingDraft(a.day);
  const [note, setNote] = useState('');
  const act = useAction();
  const { off } = countSummary(a, counts), owed = owedTotal(a);
  const close = () => act(() => api('POST', '/close', { day: a.day, counted: Object.fromEntries(METHODS.map((m) => [m, countedOf(a, counts, m)])), expected: a.expected, note }), `ปิดยอดแล้ว\nวันที่ ${dayMonth(a.day)} ${off.length ? 'บันทึกส่วนต่างไว้แล้ว' : 'ทุกช่องทางตรงกัน'}`);
  return (
    <ConfirmDialog title={`ปิดยอด ${dayMonth(a.day)}`} confirm="ปิดยอด" onConfirm={close}>
      {off.length ? <b className="text-error">ยอดไม่ตรง: {off.map((x) => `${METHOD_LABEL[x.m]} ${x.diff < 0 ? 'ขาด' : 'เกิน'} ${baht(Math.abs(x.diff))}`).join(', ')}</b> : 'ทุกช่องทางตรงกัน'}
      {owed > 0 && <><br />ค่ามือค้างจ่าย {baht(owed)} จะไปขึ้นเป็นยอดค้างของวันถัดไป</>}
      <br />ปิดแล้วจะแก้รายการของวันนั้นไม่ได้ จนกว่าเจ้าของร้านจะเปิดยอด
      {off.length > 0 && <Field label="หมายเหตุ (ไม่ใส่ก็ได้)" className="mt-4"><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="เช่น ทอนเงินผิด" /></Field>}
    </ConfirmDialog>
  );
}

export function ReopenDayDialog({ accounts: a }: { accounts: Accounts }) {
  const draft = useClosingDraft(a.day);
  const act = useAction();
  const reopen = () => { draft.save({ counts: { ...a.closing!.counted } }); act(() => api('DELETE', `/close?day=${a.day}`), `เปิดยอดแล้ว\nวันที่ ${dayMonth(a.day)} แก้รายการได้ แล้วอย่าลืมปิดยอดใหม่`); };
  return <ConfirmDialog title="เปิดยอดเพื่อแก้ไหม" confirm="เปิดยอด" onConfirm={reopen}>ผลการปิดยอดของวันนี้จะถูกยกเลิก และต้องปิดยอดใหม่หลังแก้เสร็จ</ConfirmDialog>;
}

export function FloatDialog({ day, amount }: { day: string; amount: number }) {
  const [value, setValue] = useState(String(amount));
  const act = useAction();
  const submit = (e: FormEvent) => { e.preventDefault(); act(() => api('PUT', '/float', { day, amount: Number(value) }), `บันทึกเงินทอนแล้ว\n${baht(Number(value))}`); };
  return (
    <Modal title="เงินทอนตั้งต้น" size="s" foot={<Button type="submit" form="float" variant="primary">บันทึก</Button>}>
      <form id="float" onSubmit={submit} className="flex flex-col gap-3"><Field label="เงินสดในลิ้นชักตอนเปิดร้าน (บาท)"><input type="number" inputMode="numeric" min={0} step={1} value={value} onChange={(e) => setValue(e.target.value)} required /></Field><p className="mut">ใช้กับวันนี้และวันถัดไป จนกว่าจะแก้อีกครั้ง</p></form>
    </Modal>
  );
}
