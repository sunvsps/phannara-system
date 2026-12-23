export const date = (day: string) => new Date(`${day}T00:00:00Z`);
export const ymd = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => ymd(new Date(date(day).getTime() + n * 864e5));
export const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** วันที่และนาทีของวัน ตามเวลาไทย */
export type Clock = () => { day: string; min: number };
export const bangkokClock: Clock = () => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
};
/** หยุดเวลาไว้ที่ 'YYYY-MM-DDTHH:MM' สำหรับพัฒนาและทดสอบ */
export function fixedClock(at: string): Clock {
  const [day, t] = at.split('T'), [h, m] = t.split(':').map(Number);
  return () => ({ day, min: h * 60 + m });
}
