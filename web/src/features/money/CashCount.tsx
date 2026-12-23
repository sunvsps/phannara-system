import type { FormEvent, KeyboardEvent } from 'react';
import { Button, Heading, Icon } from '../../components/ui';
import { useDialog } from '../../context/DialogContext';
import { countedOf, countSummary, NOTE_VALUES, notesTotal, owedTotal } from '../../lib/accounts';
import { METHOD_LABEL, METHODS, PAY_ICON } from '../../lib/constants';
import { baht } from '../../lib/format';
import type { Accounts, Method } from '../../types';
import { CloseDayDialog, FloatDialog } from './CloseDialogs';
import { useClosingDraft } from './ClosingDraft';

const digits = (v: string, max = 9) => v.replace(/\D/g, '').slice(0, max);
/** Enter ในช่องนับเงินไปช่องถัดไป ช่องสุดท้ายไปที่ปุ่มปิดยอด */
function nextOnEnter(e: KeyboardEvent<HTMLElement>) {
  if (e.key !== 'Enter' || !(e.target instanceof HTMLInputElement)) return;
  e.preventDefault();
  const stops = [...e.currentTarget.querySelectorAll<HTMLElement>('input, [data-close]')];
  stops[stops.indexOf(e.target) + 1]?.focus();
}

/** นับแบงก์เป็นใบ แล้วรวมใส่ช่องเงินสดให้ */
export function NoteCounter({ day }: { day: string }) {
  const { notes, counts, save } = useClosingDraft(day);
  const set = (value: number, n: string) => { const next = { ...notes, [value]: n }; save({ notes: next, counts: { ...counts, cash: notesTotal(next) } }); };
  return (
    <section className="card overflow-hidden" onKeyDown={nextOnEnter}><div className="p-4"><Heading icon="savings" title="นับเงินสดเป็นใบ" sub="ใส่จำนวนใบ ระบบรวมใส่ช่องเงินสดให้ หรือข้ามไปใส่ยอดรวมเองก็ได้" /></div>
      <div className="rows border-t border-outline-variant">{NOTE_VALUES.map((v) => <label key={v} className="px-4 py-2 grid grid-cols-[88px_minmax(0,1fr)_96px] items-center gap-3"><b className="num">{v === 1 ? 'เหรียญรวม' : baht(v)}</b><input type="text" inputMode="numeric" className="text-right font-mono" value={notes[v] ?? ''} onChange={(e) => set(v, digits(e.target.value, 5))} placeholder={v === 1 ? 'บาท' : 'กี่ใบ'} /><span className="num text-right">{notes[v] && baht(Number(notes[v]) * v)}</span></label>)}</div>
    </section>
  );
}

interface Props { accounts: Accounts; when: string; editable: boolean }

/** เทียบยอดที่นับได้จริงกับยอดที่บันทึกไว้ทุกช่องทาง แล้วปิดยอด */
export function Reconcile({ accounts: a, when, editable }: Props) {
  const { open } = useDialog();
  const { counts, setCount } = useClosingDraft(a.day);
  const expected = a.closing?.expected ?? a.expected;
  const { missing, off } = countSummary(a, counts);
  const owed = owedTotal(a);
  const message = a.closing ? 'ปิดยอดเรียบร้อย' : a.openCount ? `ยังมี ${a.openCount} งานที่ยังไม่จ่าย เก็บเงินหรือกดไม่มาก่อน` : missing.length ? `ยังไม่ได้นับ ${missing.map((m) => METHOD_LABEL[m]).join(', ')}` : off.length ? 'ยอดไม่ตรง ตรวจรายการก่อน หรือปิดโดยบันทึกส่วนต่างไว้' : 'ทุกช่องทางตรงกัน ปิดยอดได้เลย';
  const submit = (e: FormEvent) => { e.preventDefault(); open(<CloseDayDialog accounts={a} />); };
  return (
    <form className="card overflow-hidden" onSubmit={submit} onKeyDown={nextOnEnter}><div className="p-4"><Heading icon="balance" title={`นับเงิน${when}`} sub="ใส่ยอดที่นับได้จริง ระบบเทียบกับที่บันทึกไว้ให้ทันที" /></div>
      <div className="rows border-t border-outline-variant">{METHODS.map((m) => {
        const n = countedOf(a, counts, m);
        return (
          <div key={m} className="p-4 grid grid-cols-[minmax(0,1fr)_136px] gap-x-3 gap-y-1 items-center">
            <div className="flex items-center gap-2 text-title-md"><Icon name={PAY_ICON[m]} className="text-secondary" />{METHOD_LABEL[m]}</div>
            <input type="text" inputMode="numeric" aria-label={`ยอดนับจริง ${METHOD_LABEL[m]}`} className="text-right font-mono" placeholder="นับได้" disabled={!editable} value={n ?? ''} onChange={(e) => { const v = digits(e.target.value); setCount(m, v === '' ? null : Number(v)); }} />
            <div className="text-body-md">ควรมี <span className="num">{baht(expected[m])}</span><FlowNote accounts={a} method={m} when={when} editable={editable} /></div>
            <div className="flex flex-col items-end gap-1 self-start"><Difference counted={n} expected={expected[m]} />{editable && expected[m] !== 0 && <Button small tabIndex={-1} aria-label={`${METHOD_LABEL[m]} นับได้เท่าที่ควรมี`} onClick={() => setCount(m, expected[m])}>นับได้เท่านี้</Button>}</div>
          </div>
        );
      })}</div>
      <div className="p-4 border-t border-shining-gold bg-secondary-container flex flex-col gap-3">
        <p className="text-label-lg" aria-live="polite">{message}{owed > 0 && !a.closing && <><br /><span className="text-error">ค่ามือค้างจ่าย {baht(owed)} ถ้าจะจ่ายวันนี้ ให้จ่ายก่อนปิดยอด</span></>}</p>
        {!a.closing && <Button type="submit" data-close variant="primary" icon="lock" disabled={!editable || a.openCount > 0 || missing.length > 0}>{off.length && !missing.length ? 'ปิดยอดพร้อมส่วนต่าง' : 'ปิดยอด'}</Button>}</div>
    </form>
  );
}

function FlowNote({ accounts: a, method: m, when, editable }: { accounts: Accounts; method: Method; when: string; editable: boolean }) {
  const { open } = useDialog();
  const f = a.flow[m];
  if (m === 'cash') return <div className="mut">เงินทอน {baht(a.float)} + เข้า {baht(f.in)} − จ่ายออก {baht(f.out)}{editable && <> <button type="button" tabIndex={-1} className="underline text-secondary min-h-[40px]" onClick={() => open(<FloatDialog day={a.day} amount={a.float} />)}>แก้เงินทอน</button></>}</div>;
  if (!f.in && !f.out) return <div className="mut">{when}ไม่มีรายการ</div>;
  return <div className="mut">ดูยอดเงินเข้าในแอป{f.out > 0 && ` (โอนออก ${baht(f.out)} ไม่ต้องหักเอง)`}</div>;
}
function Difference({ counted, expected }: { counted: number | null; expected: number }) {
  if (counted == null) return <span className="text-label-lg mut">ยังไม่ได้นับ</span>;
  const diff = counted - expected;
  return diff ? <span className="text-label-lg text-error">{diff < 0 ? 'ขาด' : 'เกิน'} {baht(Math.abs(diff))}</span> : <span className="text-label-lg text-tertiary">ตรงกัน</span>;
}
