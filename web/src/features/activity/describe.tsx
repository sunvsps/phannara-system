import type { ReactNode } from 'react';
import { KIND_LABEL, PAY_LABEL } from '../../lib/constants';
import { baht, dayMonth, shortDate, time } from '../../lib/format';
import { REPORTS } from '../../lib/reports';
import type { AuditRow, Day, PayMethod, Program } from '../../types';

const ICONS: Record<string, string> = {
  'job.create': 'add_circle', 'job.past': 'history', 'job.arrive': 'how_to_reg', 'job.checkin': 'play_arrow', 'job.cancel': 'cancel', 'job.edit': 'edit', 'job.form': 'photo_camera', 'job.pay': 'payments', 'job.editPay': 'edit', 'job.undoPay': 'undo', 'day.close': 'lock', 'day.reopen': 'lock_open',
  expense: 'receipt_long', expenses: 'delete', payout: 'diversity_3', payouts: 'delete', attendance: 'schedule', auth: 'login', customer: 'person', course: 'card_membership', promotion: 'sell', program: 'spa', therapist: 'groups', user: 'badge', report: 'download', float: 'savings',
};
export const iconOf = (action: string) => ICONS[action] ?? ICONS[action.split('.')[0]] ?? 'info';
/** รายการที่แก้หรือลบของเดิม เจ้าของร้านควรเห็นเด่น */
export const isSensitive = (action: string) => /cancel|undo|delete|reopen|editPay|expense.edit|program.edit/.test(action);

/** หลักฐานว่าลูกค้ายินยอมให้เก็บข้อมูลสุขภาพเมื่อไร ใครเป็นคนถาม */
const consent = (d: Record<string, any>) => (d.consent == null ? '' : d.consent ? 'ยินยอมให้เก็บข้อมูลสุขภาพ' : 'ไม่ยินยอมให้เก็บข้อมูลสุขภาพ');
const withConsent = (text: string, d: Record<string, any>) => [text, consent(d)].filter(Boolean).join(' • ');

/** แปลประวัติหนึ่งแถวเป็นภาษาคน */
export function describe(r: AuditRow, day: Pick<Day, 'therapists' | 'beds'>): [title: ReactNode, detail: string] {
  const d = r.detail ?? {}, who = <b>{r.customer}</b>;
  const job = [r.service_name, r.job_day && `${dayMonth(r.job_day)} ${time(r.start_min)}`, r.therapist].filter(Boolean).join(' • ');
  const by = (m?: string) => PAY_LABEL[m as PayMethod] ?? '';
  const money = (n?: number) => baht(n ?? 0);
  const paid = (x?: { net?: number; method?: string }) => `${money(x?.net)} ${by(x?.method)}`;
  const amount = <b>{money(d.amount)}</b>;
  switch (r.action) {
    case 'auth.login': return ['เข้าสู่ระบบ', ''];
    case 'auth.logout': return ['ออกจากระบบ', ''];
    case 'job.create': return [<>ลงคิว{d.source === 'walkin' ? ' Walk-in' : 'ล่วงหน้า'} {who}</>, withConsent(`${job} • ${money(d.price)}`, d)];
    case 'job.past': return [<>ลงงานย้อนหลัง {who} <b>{d.method === 'course' ? 'ตัดคอร์ส' : paid(d)}</b></>, [job, d.promo].filter(Boolean).join(' • ')];
    case 'job.arrive': return [<>{who} มาถึงร้านแล้ว</>, withConsent(job, d)];
    case 'job.checkin': return [<>เริ่มนวด {who}</>, withConsent(job, d)];
    case 'job.cancel': return [<>ยกเลิกคิว {who}</>, job];
    case 'job.edit': return [<>แก้ไขงาน {who}</>, jobChanges(d.from ?? {}, d.to ?? {}, day) + (consent(d) && ` • ${consent(d)}`)];
    case 'job.form': return [<>แนบรูปใบกรอกของ {who}</>, job];
    case 'job.pay': return [<>รับเงิน {who} <b>{d.method === 'course' ? 'ตัดคอร์ส' : paid(d)}</b></>, [job, d.promo].filter(Boolean).join(' • ')];
    case 'job.editPay': return [<>แก้การรับเงิน {who}</>, `${paid(d.from)} → ${paid(d.to)}`];
    case 'job.undoPay': return [<>แก้กลับเป็นยังไม่จ่าย {who}</>, `เดิม ${paid(d)}`];
    case 'expense.create': return [<>บันทึกรายจ่าย <b>{d.title} {money(d.amount)}</b></>, `${d.category} • ${by(d.method)}`];
    case 'expense.edit': return [<>แก้รายจ่าย <b>{d.to?.title}</b></>, `${money(d.from?.amount)} ${by(d.from?.method)} → ${money(d.to?.amount)} ${by(d.to?.method)}`];
    case 'expenses.delete': return [<>ลบรายจ่าย <b>{d.title} {money(d.amount)}</b></>, by(d.method)];
    case 'payout.create': return [<>จ่ายค่ามือ {r.therapist} {amount}</>, by(d.method)];
    case 'payouts.delete': return [<>ลบการจ่ายค่ามือ {r.therapist} {amount}</>, by(d.method)];
    case 'float.set': return [<>ตั้งเงินทอน {amount}</>, ''];
    case 'day.close': return [<>ปิดยอด <b>{d.day && shortDate(d.day)}</b></>, [closeResult(d, by), d.note].filter(Boolean).join(' • ')];
    case 'day.reopen': return [<>เปิดยอดเพื่อแก้ <b>{d.day && shortDate(d.day)}</b></>, ''];
    case 'attendance.arrive': return [`ลงเวลาถึงร้าน ${r.therapist}`, time(d.at ?? 0)];
    case 'attendance.leave': return [`ลงเวลากลับ ${r.therapist}`, time(d.at ?? 0)];
    case 'attendance.auto': return [`${r.therapist} ลืมตอกออก ระบบตอกออกให้`, `${shortDate(d.day!)} • ${time(d.at ?? 0)}`];
    case 'attendance.back': return [`${r.therapist} กลับมาทำงาน`, ''];
    case 'attendance.fix': return [`แก้เวลาเข้า-ออกงาน ${r.therapist}`, `${shortDate(d.day!)} • ${d.from} → ${d.to}`];
    case 'attendance.undo': return [`ยกเลิกเวลาถึงร้าน ${r.therapist}`, ''];
    case 'customer.create': return [<>เพิ่มลูกค้า {who}</>, consent(d)];
    case 'customer.edit': return [<>แก้ข้อมูลลูกค้า {who}</>, consent(d)];
    case 'customer.delete': return ['ลบข้อมูลลูกค้าตามคำขอ', ''];
    case 'course.create': return [<>{d.method === 'before' ? 'บันทึกคอร์สเดิม' : <>ขายคอร์ส <b>{money(d.price)}</b></>} ให้ {who}</>, [r.package, by(d.method)].filter(Boolean).join(' • ')];
    case 'course.adjust': return [<>{d.delta < 0 ? 'ลด' : 'เติม'}สิทธิ์คอร์ส 1 ครั้ง {who}</>, r.package ?? ''];
    case 'course.delete': return [<>{d.voided ? 'ยกเลิกการขายคอร์ส' : 'ปิดคอร์ส'} {who}</>, r.package ?? ''];
    case 'promotion.create': return [`เพิ่มโปรโมชั่น ${r.promotion}`, ''];
    case 'promotion.edit': return [`แก้โปรโมชั่น ${r.promotion}`, ''];
    case 'promotion.active': return [`${d.active ? 'เปิด' : 'ปิด'}โปรโมชั่น ${r.promotion}`, ''];
    case 'program.create': return [<>เพิ่มโปรแกรม <b>{d.name}</b></>, optionsText(d.options)];
    case 'program.edit': return [<>แก้โปรแกรม <b>{d.name}</b></>, programChanges(d.from, d.to)];
    case 'program.active': return [<>{d.active ? 'เปิดขาย' : 'ปิดขาย'} <b>{d.name}</b></>, ''];
    case 'therapist.create': return [`เพิ่มหมอนวด ${r.therapist}`, ''];
    case 'therapist.edit': return [`แก้ข้อมูลหมอนวด ${r.therapist}`, ''];
    case 'therapist.photo': return [`เปลี่ยนรูป ${r.therapist}`, ''];
    case 'therapist.active': return [`${d.active ? 'เปิด' : 'พัก'}การใช้งาน ${r.therapist}`, ''];
    case 'report.export': return [<>ดาวน์โหลด Excel <b>{d.key === 'all' ? 'ทุกรายงาน' : REPORTS.find(([k]) => k === d.key)?.[1]}</b></>, d.from ? `${shortDate(d.from)} – ${shortDate(d.to)}` : ''];
    case 'user.create': return [`เพิ่มบัญชี ${r.target}`, ''];
    case 'user.edit': return [`แก้บัญชี ${r.target}`, [d.passwordChanged && 'เปลี่ยนรหัสผ่าน', d.active === false && 'ปิดบัญชี'].filter(Boolean).join(' • ')];
    default: return [r.action, ''];
  }
}

type Options = Program['options'];
const optionsText = (o: Options) => o.map((x) => `${x.minutes} นาที ${baht(x.price)}`).join(' • ');
function programChanges(f: Program, t: Program) {
  const priceOf = (o: Options, m: number) => o.find((x) => x.minutes === m)?.price;
  return [
    f.name !== t.name && `ชื่อเดิม ${f.name}`,
    f.kind !== t.kind && `ประเภท ${KIND_LABEL[f.kind]} → ${KIND_LABEL[t.kind]}`,
    ...t.options.map((o) => { const old = priceOf(f.options, o.minutes); return old == null ? `เพิ่ม ${o.minutes} นาที ${baht(o.price)}` : old !== o.price && `${o.minutes} นาที ${baht(old)} → ${baht(o.price)}`; }),
    ...f.options.map((o) => priceOf(t.options, o.minutes) == null && `เอา ${o.minutes} นาทีออก`),
  ].filter(Boolean).join(' • ') || 'ไม่มีอะไรเปลี่ยน';
}

function jobChanges(f: Record<string, any>, t: Record<string, any>, { therapists, beds }: Pick<Day, 'therapists' | 'beds'>) {
  const name = (id: string) => therapists.find((x) => x.id === id)?.name ?? 'คนที่พักงานแล้ว';
  return [
    f.day && f.day !== t.day && `ย้ายวัน ${shortDate(f.day)} → ${shortDate(t.day)}`,
    f.price != null && f.price !== t.price && `ราคา ${baht(f.price)} → ${baht(t.price)}`,
    f.start != null && f.start !== t.start && `เวลา ${time(f.start)} → ${time(t.start)}`,
    f.therapist && f.therapist !== t.therapist && `หมอ ${name(f.therapist)} → ${name(t.therapist)}`,
    f.bed && f.bed !== t.bed && `ย้ายไป ${beds.find((b) => b.id === t.bed)?.name ?? 'จุดที่ปิดใช้แล้ว'}`,
    f.service && f.service !== t.service && `โปรแกรม ${f.service} → ${t.service}`,
  ].filter(Boolean).join(' • ') || 'แก้รายละเอียด';
}
function closeResult(d: Record<string, any>, by: (m: string) => string) {
  const off = Object.keys(d.counted ?? {}).filter((k) => d.counted[k] !== d.expected[k]);
  if (off.length) return off.map((k) => `${by(k)} ${d.counted[k] < d.expected[k] ? 'ขาด' : 'เกิน'} ${baht(Math.abs(d.counted[k] - d.expected[k]))}`).join(' • ');
  return d.diff ? `${d.diff < 0 ? 'เงินขาด' : 'เงินเกิน'} ${baht(Math.abs(d.diff))}` : 'ยอดตรงกัน';
}
