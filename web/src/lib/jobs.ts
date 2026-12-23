import { STATUS_LABEL } from './constants';
import { sum } from './format';
import type { Bed, Day, Job, Kind, Promotion, Service } from '../types';

export const netOf = (j: Job) => j.net ?? j.price;
export const statusOf = (j: Job) => (j.status === 'pend' && j.here_min != null ? 'มาถึงแล้ว รอเริ่ม' : STATUS_LABEL[j.status]);
/** เวลาที่งานถัดไปจะเสร็จ (Infinity ถ้าไม่มีใครนวดอยู่) */
export const nextEnd = (jobs: Job[]) => Math.min(...jobs.filter((j) => j.status === 'in').map((j) => j.end_min));
export const totalNet = (jobs: Job[]) => sum(jobs, netOf);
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

export const canUsePromotion = (p: Promotion, j: Job) => p.active && (!p.tier || p.tier === j.tier) && (!p.kinds || p.kinds.includes(j.kind)) && (p.from_min == null || (j.start_min >= p.from_min && j.start_min < p.to_min!));
export const discounted = (price: number, pct: number) => Math.round(price * (100 - pct) / 100);
/** สมาชิกมีส่วนลดของระดับตัวเอง เลือกไว้ให้ก่อน เปลี่ยนได้ */
export const defaultPromotion = (promotions: Promotion[], j: Job) => (j.status === 'paid' ? j.promo_id : promotions.find((p) => p.tier && canUsePromotion(p, j))?.id ?? null);

const range = (n: number, f: (i: number) => number, extra: number) => [...new Set([...Array.from({ length: n }, (_, i) => f(i)), extra])].sort((a, b) => a - b);
export const hourOptions = (h: number): [number, string][] => range(10, (i) => i + 11, h).map((x) => [x, `${x} น.`]);
export const minuteOptions = (m: number): [number, string][] => range(12, (i) => i * 5, m).map((x) => [x, `${String(x).padStart(2, '0')} นาที`]);

export const isToday = (d: Day) => d.day === d.today;
