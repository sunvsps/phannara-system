import { useDay, useSetDay } from '../context/DayContext';
import { addDays, formatDate } from '../lib/format';
import { isToday } from '../lib/jobs';
import { Button, Icon } from './ui';

export function DayPicker() {
  const d = useDay();
  const setDay = useSetDay();
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Button icon="chevron_left" className="!px-2.5" aria-label="วันก่อนหน้า" onClick={() => setDay(addDays(d.day, -1))} />
      <input type="date" aria-label="วันที่" className="!w-[150px]" value={d.day} onChange={(e) => e.target.value && setDay(e.target.value)} />
      <Button icon="chevron_right" className="!px-2.5" aria-label="วันถัดไป" onClick={() => setDay(addDays(d.day, 1))} />
      {!isToday(d) && <><Button icon="today" variant="primary" onClick={() => setDay(null)}>กลับมาวันนี้</Button><b className="px-3 py-2 rounded bg-error text-white text-label-lg">กำลังดู {formatDate(d.day, { weekday: 'short', day: 'numeric', month: 'short' })} ไม่ใช่วันนี้</b></>}
    </div>
  );
}

export const ClosedNotice = () => (useDay().closed ? <div className="gold p-3 flex items-center gap-2 text-label-lg"><Icon name="lock" className="text-secondary" />ปิดยอดของวันนี้แล้ว แก้ไขไม่ได้จนกว่าเจ้าของร้านจะเปิดยอด</div> : null);
