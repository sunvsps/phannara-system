import { useDay } from '../context/DayContext';
import { dayMonth } from '../lib/format';
import { isToday } from '../lib/jobs';
import type { Accounts } from '../types';

/** สถานะของวันที่กำลังดูบัญชี: แก้ได้ไหม และเรียกวันนั้นว่าอะไร */
export function useAccountDay(a: Accounts) {
  const d = useDay();
  const future = a.day > d.today;
  return { d, future, today: isToday(d), when: isToday(d) ? 'วันนี้' : ` ${dayMonth(a.day)}`, editable: !a.closing && !future };
}
