import { Button, Checkbox } from '../../components/ui';
import { messageOf } from '../../lib/api';
import { baht, time } from '../../lib/format';
import type { Hint, PreviewResult } from '../../types';
import type { Booking } from './useBooking';

/** ผลที่ระบบจัดคิวให้: หมอนวด เตียง เวลา และทางเลือกถ้าจัดไม่ได้ */
export function PlanPanel({ booking: b }: { booking: Booking }) {
  return (
    <section aria-label="ระบบจัดคิวให้" aria-live="polite" className="p-4 rounded-lg bg-secondary-container border border-shining-gold"><p className="mut mb-1">ระบบจัดคิวให้</p>
      {b.removed && b.all.length < 8 && <p className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-shining-gold/60"><span>ลบ {b.removed.customer.trim()} แล้ว</span><Button small icon="undo" onClick={b.undoRemove}>เลิกทำ</Button></p>}
      {b.error ? <b className="text-error">{messageOf(b.error)}</b> : b.results.length ? <>{b.results.map((r, i) => <PlanRow key={i} result={r} index={i} booking={b} />)}{b.plan?.hint && <HintBox hint={b.plan.hint} many={b.all.length > 1} onUse={b.useHint} />}</> : <span className="mut">กำลังจัดคิว</span>}
    </section>
  );
}

function PlanRow({ result: r, index: i, booking: b }: { result: PreviewResult; index: number; booking: Booking }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1">
      <div>
        {b.all.length > 1 && <><b>{b.all[i].customer || `ลูกค้าคนที่ ${i + 1}`}</b><br /></>}
        {r.error ? <b className="text-error">{r.error}</b> : <><b className="text-title-md">{r.therapist} • {r.bed}</b><br /><span className="num">{time(r.start)}–{time(r.end)}</span>{r.wait > 0 && <span className="mut"> รอ {r.wait} นาที เพราะ {r.therapist} ถึงคิวก่อน</span>}</>}
        {r.ask && <><p className="text-error font-semibold mt-1">ไม่มีหมอนวดหญิงว่างเวลานี้{r.waitUntil ? ` หรือรอถึง ${time(r.waitUntil)}` : ''}</p><Checkbox checked={Boolean(b.all[i].acceptMale)} onChange={(on) => b.setAcceptMale(i, on)}>ถามแล้ว ลูกค้ารับหมอนวดชายได้</Checkbox></>}
      </div>
      <div className="flex items-center gap-2">{!r.error && <span className="num text-title-md">{baht(r.price)}</span>}{i < b.group.length && <><Button small aria-label={`แก้ ${b.all[i].customer.trim()}`} onClick={() => b.editGuest(i)}>แก้</Button><Button small aria-label={`ลบ ${b.all[i].customer.trim()}`} onClick={() => b.removeGuest(i)}>ลบ</Button></>}</div>
    </div>
  );
}

function HintBox({ hint, many, onUse }: { hint: Hint; many: boolean; onUse: (start: number) => void }) {
  const { short, earliest } = hint;
  return (
    <div className="flex flex-col items-start gap-2 pt-3 mt-2 border-t border-shining-gold/60">
      {short && <p className="text-label-lg">{short.name} ว่างอยู่ แต่รับได้ไม่เกิน {short.minutes} นาที ลองเลือกโปรแกรมที่สั้นลง</p>}
      {earliest ? <Button variant="gold" icon="schedule" className="!shrink" onClick={() => onUse(earliest.start)}>{many ? 'เริ่มพร้อมกัน' : 'เร็วสุด'} {time(earliest.start)} กับ {earliest.therapists.join(', ')}</Button>
        : <p className="mut">{many ? 'วันนี้ไม่มีช่วงที่เริ่มพร้อมกันได้' : 'วันนี้ไม่มีช่วงว่างพอสำหรับโปรแกรมนี้'}</p>}
    </div>
  );
}
