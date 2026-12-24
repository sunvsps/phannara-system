import { STATUS_LABEL } from './constants';
import { sum } from './format';
import type { Bed, Day, DayCourse, Job, Kind, Promotion, Service } from '../types';

export const netOf = (j: Job) => j.net ?? j.price;
export const statusOf = (j: Job) => (j.status === 'pend' && j.here_min != null ? 'มาถึงแล้ว รอเริ่ม' : STATUS_LABEL[j.status]);
/** เวลาที่งานถัดไปจะเสร็จ (Infinity ถ้าไม่มีใครนวดอยู่) */
export const nextEnd = (jobs: Job[]) => Math.min(...jobs.filter((j) => j.status === 'in').map((j) => j.end_min));
export const totalNet = (jobs: Job[]) => sum(jobs, netOf);
/** ค้นงานจากชื่อลูกค้า เบอร์ หมอนวด หรือโปรแกรม พิมพ์เบอร์มีขีดหรือเว้นวรรคก็เจอ */
export function searchJobs(jobs: Job[], text: string) {
  const words = text.trim().toLowerCase(), digits = /^[\d\s-]+$/.test(words) ? words.replace(/\D/g, '') : '';
  if (!words) return jobs;
  return jobs.filter((j) => [j.customer, j.phone, j.therapist, j.therapist_nick, j.service_name].some((v) => v?.toLowerCase().includes(words)) || (digits !== '' && !!j.phone?.replace(/\D/g, '').includes(digits)));
}
/** งานที่ยังใช้หมอนวดหรือเตียงเดียวกันอยู่ */
export const blockerOf = (jobs: Job[], j: Job) => jobs.find((x) => x.id !== j.id && x.status === 'in' && (x.therapist_id === j.therapist_id || x.bed_id === j.bed_id));

export const bedsFor = (beds: Bed[], kind: Kind) => beds.filter((b) => b.kind === kind || (kind === 'thai' && b.kind === 'spare'));
export const programs = (services: Service[]) => [...new Set(services.map((s) => s.name))];
export const durations = (services: Service[], name: string) => services.filter((s) => s.name === name).sort((a, b) => a.minutes - b.minutes);
/** เปลี่ยนโปรแกรมแล้วคงเวลาเดิมไว้ถ้ามี ไม่มีให้ใช้ 60 นาที */
export const switchProgram = (services: Service[], name: string, minutes?: number) => {
  const list = durations(services, name);
  return list.find((s) => s.minutes === minutes) ?? list.find((s) => s.minutes === 60) ?? list[0];
};
/** "Foot Massage นวดเท้า" → ชื่อไทยกับชื่ออังกฤษ */
export const splitName = (name: string) => { const at = Math.max(0, name.search(/[฀-๿]/)); return { thai: name.slice(at), english: name.slice(0, at).trim() }; };

export const canUsePromotion = (p: Promotion, j: Pick<Job, 'tier' | 'kind' | 'start_min'>) => p.active && (!p.tier || p.tier === j.tier) && (!p.kinds || p.kinds.includes(j.kind)) && (p.from_min == null || (j.start_min >= p.from_min && j.start_min < p.to_min!));
/** คอร์สตัดได้เฉพาะโปรแกรมและเวลาที่ขาย กฎเดียวกับเซิร์ฟเวอร์ */
export const courseCovers = (c: DayCourse, j: Job) => c.service_name === null || (c.service_id !== null && c.service_id === j.service_id) || (c.service_name === j.service_name && c.minutes === j.minutes);
export const discounted = (price: number, pct: number) => Math.round(price * (100 - pct) / 100);
/** สมาชิกมีส่วนลดของระดับตัวเอง เลือกไว้ให้ก่อน เปลี่ยนได้ */
export const defaultPromotion = (promotions: Promotion[], j: Job) => (j.status === 'paid' ? j.promo_id : promotions.find((p) => p.tier && canUsePromotion(p, j))?.id ?? null);

export const isToday = (d: Day) => d.day === d.today;
