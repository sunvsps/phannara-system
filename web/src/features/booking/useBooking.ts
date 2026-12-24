import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useDay } from '../../context/DayContext';
import { api } from '../../lib/api';
import { CLOSE, OPEN } from '../../lib/constants';
import { askHealth, toHealth, type HealthDraft } from '../../lib/health';
import type { Customer, Day, Gender, Preview } from '../../types';

export type Source = 'booking' | 'walkin';
/** ลูกค้าหนึ่งคนในฟอร์มลงคิว */
export interface Guest {
  customer: string; phone: string; note: string; gender: Gender; serviceId: string; start: number;
  therapistId?: string; bedId?: string; acceptMale?: boolean; known?: Customer; /** Reception ยืนยันแล้วว่าเป็นลูกค้าใหม่ */ isNew?: boolean; health: HealthDraft;
}
export type Preset = Partial<Pick<Guest, 'bedId' | 'serviceId'>>;

function newGuest(d: Day, source: Source, day: string, preset?: Partial<Guest>): Guest {
  const soon = Math.min(CLOSE - 60, Math.max(OPEN, Math.ceil((d.clock + 15) / 15) * 15));
  return { customer: '', phone: '', note: '', gender: 'F', serviceId: d.services[0].id, start: source === 'walkin' ? Math.max(OPEN, d.clock) : day === d.today ? soon : OPEN, health: askHealth(), ...preset };
}
const placement = (g: Guest) => ({ gender: g.gender, serviceId: g.serviceId, start: g.start, ...(g.therapistId && { therapistId: g.therapistId }), ...(g.bedId && { bedId: g.bedId }) });
export const toItem = (g: Guest, source: Source) => ({
  ...placement(g), customer: g.customer.trim(), phone: g.phone, note: g.note, ...(g.known && { customerId: g.known.id }), ...(g.acceptMale && { acceptMale: true }), ...(source === 'walkin' && { health: toHealth(g.health) }),
});

/** ฟอร์มลงคิวและ Walk-in รองรับลูกค้าที่มาพร้อมกันหลายคน เซิร์ฟเวอร์เป็นคนจัดหมอนวดและเตียงให้ */
export function useBooking(source: Source, preset?: Preset) {
  const d = useDay();
  const [day, setDay] = useState(d.day);
  const [group, setGroup] = useState<Guest[]>([]); // คนที่กรอกเสร็จแล้ว
  const [current, setCurrent] = useState(() => newGuest(d, source, d.day, preset));
  const [removed, setRemoved] = useState<{ guest: Guest; at: number }[]>([]); // คนที่ลบไป เลิกทำได้
  const all = [...group, current];
  const update = (patch: Partial<Guest>) => setCurrent((g) => ({ ...g, ...patch }));
  const updateAll = (patch: Partial<Guest>) => { setGroup((l) => l.map((g) => ({ ...g, ...patch }))); update(patch); };

  // จัดคิวใหม่เฉพาะเมื่อข้อมูลที่มีผลเปลี่ยน พิมพ์ชื่อหรือหมายเหตุไม่ต้องถามเซิร์ฟเวอร์
  const items = all.map(placement);
  const preview = useQuery({ queryKey: ['preview', day, source, items], queryFn: () => api<Preview>('POST', '/preview', { day, source, items: items.map((x) => ({ ...x, customer: '' })) }), placeholderData: keepPreviousData, gcTime: 0, retry: false });
  const plan = preview.isError ? undefined : preview.data;
  const results = plan?.results.length === all.length ? plan.results : [];
  const mustAsk = results.some((r, i) => r.ask && !all[i].acceptMale);
  const ready = results.length > 0 && !preview.isPlaceholderData && !results.some((r) => r.error) && !mustAsk;

  return {
    day, setDay, group, current, all, plan, results, ready, error: preview.error, refetch: preview.refetch, update,
    /** มาพร้อมกันใช้เวลาเดียวกัน */
    setStart: (start: number) => updateAll({ start }),
    useHint: (start: number) => updateAll({ start }),
    pickCustomer: (c: Customer) => setCurrent((g) => ({ ...g, known: c, isNew: false, customer: c.name, phone: c.phone, gender: c.gender, acceptMale: false, health: c.health?.flag || g.known?.health?.flag ? askHealth(c.health) : g.health })),
    newCustomer: () => update({ isNew: true }),
    /** กลับไปเลือกใหม่ ลูกค้าใหม่เก็บชื่อไว้ให้แก้ ลูกค้าเดิมล้างข้อมูลของคนนั้นออก ไม่ให้ติดไปกับคนถัดไป */
    clearCustomer: () => setCurrent((g) => (g.known ? { ...g, known: undefined, customer: '', phone: '', health: g.known.health?.flag ? askHealth() : g.health } : { ...g, isNew: false })),
    setAcceptMale: (i: number, acceptMale: boolean) => (i === group.length ? update({ acceptMale }) : setGroup((l) => l.map((g, k) => (k === i ? { ...g, acceptMale } : g)))),
    addGuest: () => { setGroup(all); setCurrent(newGuest(d, source, day, { start: current.start, serviceId: current.serviceId })); },
    /** สลับคนที่เลือกขึ้นมาแก้ คนที่กรอกอยู่ถ้ามีชื่อแล้วเก็บเข้ากลุ่มไว้ */
    editGuest: (i: number) => { setGroup(group.flatMap((g, k) => (k !== i ? [g] : current.customer.trim() ? [current] : []))); setCurrent(group[i]); },
    removed: removed.at(-1)?.guest,
    removeGuest: (i: number) => { setRemoved([...removed, { guest: group[i], at: i }]); setGroup(group.filter((_, k) => k !== i)); },
    /** มาพร้อมกันใช้เวลาเดียวกัน จึงใช้เวลาเริ่มล่าสุดของกลุ่ม */
    undoRemove: () => {
      const last = removed.at(-1);
      if (!last) return;
      setRemoved(removed.slice(0, -1));
      setGroup(group.toSpliced(last.at, 0, { ...last.guest, start: current.start }));
    },
  };
}
export type Booking = ReturnType<typeof useBooking>;
