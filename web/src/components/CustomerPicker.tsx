import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useDebounced } from '../hooks/useDebounced';
import { useNotice } from '../context/NoticeContext';
import { get, query } from '../lib/api';
import { coursesText } from '../lib/format';
import type { Customer, CustomerList } from '../types';
import { Button, CourseTag, Icon } from './ui';

const MIN = 2; // พิมพ์กี่ตัวจึงเริ่มค้น
const LIMITS = [50, 300]; // เซิร์ฟเวอร์ส่งมาไม่เกินเท่านี้ (Reception, เจ้าของร้าน)
const search = (q: string) => ({ queryKey: ['suggest', q], queryFn: () => get<CustomerList>(`/customers?${query({ q })}`) });

const CHECKING = 'กำลังตรวจชื่อลูกค้าเดิม\nยังไม่ต้องกดซ้ำ';
/**
 * มีลูกค้าเดิมชื่อใกล้เคียงไหม ใช้ถามก่อนสร้างลูกค้าใหม่ ค้นไม่ได้ถือว่าไม่มี จะได้ไม่ขวางงาน ถ้าช้าหรือกดซ้ำให้บอกว่ากำลังตรวจ
 * form = ข้อมูลในฟอร์มตอนนี้ ถ้าถูกแก้หรือปิดฟอร์มระหว่างรอ ได้ 'stop' ห้ามทำต่อด้วยข้อมูลเก่า
 */
export function useSimilarCheck(form: unknown) {
  const client = useQueryClient();
  const { notify, clear } = useNotice();
  const key = JSON.stringify(form), now = useRef<string | null>(key), busy = useRef(false);
  useEffect(() => { now.current = key; return () => { now.current = null; }; }, [key]);
  return async (name: string): Promise<'none' | 'found' | 'stop'> => {
    if (busy.current) { notify(CHECKING, 'busy'); return 'stop'; }
    if (name.trim().length < MIN) return 'none';
    busy.current = true;
    const slow = setTimeout(() => notify(CHECKING, 'busy'), 400);
    const found = await client.fetchQuery({ ...search(name.trim()), retry: false }).then((r) => r.customers.length > 0, () => false);
    clearTimeout(slow);
    clear('busy');
    busy.current = false;
    return now.current !== key ? 'stop' : found ? 'found' : 'none';
  };
}
export const CHOOSE_CUSTOMER = 'มีลูกค้าเดิมชื่อใกล้เคียง เลือกก่อนว่าเป็นคนเดิมหรือลูกค้าใหม่';

interface PickerProps { text: string; onPick: (c: Customer) => void; /** ไม่ใส่ = ช่องเบอร์ ขึ้นเฉพาะตอนเจอคนเดิม */ onNew?: () => void; off?: boolean; min?: number; className?: string; children: ReactNode; /** ช่องที่อยู่แถวเดียวกัน ต้องมาหลังรายชื่อ กด Tab จากช่องค้นจะได้เข้ารายชื่อก่อน */ beside?: ReactNode }

/** ครอบช่องกรอก แล้วแสดงลูกค้าเดิมที่ใกล้เคียงลอยทับฟอร์ม ไม่ดันช่องด้านล่าง รายชื่อยาวเลื่อนดูข้างใน */
export function CustomerPicker({ text, onPick, onNew, off, min = MIN, className = '', children, beside }: PickerProps) {
  const box = useRef<HTMLDivElement>(null), list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const { clear } = useNotice();
  const typed = text.trim(), q = useDebounced(typed);
  const active = open && !off && typed.length >= min;
  const { data, isError } = useQuery({ ...search(q), enabled: active && q.length >= min, refetchInterval: false, placeholderData: keepPreviousData });
  const found = data?.customers ?? [], n = found.length;
  // แตะหรือ Tab ไปที่อื่นแล้วปิด ไม่ใช้ onBlur เพราะ Safari ไม่ย้ายโฟกัสไปที่ปุ่มที่แตะ
  useEffect(() => {
    if (!active) return;
    const leave = (e: Event) => { const t = e.target as Node; if (!list.current?.contains(t) && !(t instanceof HTMLInputElement && box.current?.contains(t))) setOpen(false); };
    // แตะปุ่มใน Safari โฟกัสไปที่ <dialog> ที่ครอบอยู่ก่อนเกิด click ถ้าปิดตอนนั้นปุ่มหายไปและเลือกไม่ติด
    const refocus = (e: Event) => { if (!(e.target as Node).contains(box.current)) leave(e); };
    document.addEventListener('pointerdown', leave);
    document.addEventListener('focusin', refocus);
    return () => { document.removeEventListener('pointerdown', leave); document.removeEventListener('focusin', refocus); };
  }, [active]);
  const show = (e: { target: EventTarget }) => { if (e.target instanceof HTMLInputElement) setOpen(true); };
  /** รายชื่อหายไปแล้วโฟกัสต้องไม่หลุด กลับไปที่ช่องที่พิมพ์ */
  const shut = () => { if (list.current?.contains(document.activeElement)) box.current?.querySelector('input')?.focus(); setOpen(false); };
  /** เลือกแล้ว ปิดรายชื่อและเอาคำเตือนให้เลือกออก */
  const choose = (done: () => void) => { setOpen(false); clear('bad'); done(); };
  return (
    <div ref={box} className={`relative ${className}`} onFocus={show} onInput={show} onClick={show}
      onKeyDown={(e) => { if (active && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); } }}>
      {children}
      {active && (onNew || n > 0) && <div ref={list} role="group" aria-label="เลือกลูกค้า" className="absolute z-[4] inset-x-0 top-full mt-1 rounded-lg border-2 border-secondary bg-surface overflow-hidden shadow-lg">
        <p role="status" className="mut px-3 py-1.5 border-b border-outline-variant">{isError ? 'ค้นหาลูกค้าเดิมไม่ได้' : !data ? 'กำลังค้นหา' : n ? `ลูกค้าเดิม ${n} คน${LIMITS.includes(n) ? 'ขึ้นไป' : ''}${n > 3 ? ' เลื่อนดูได้ หรือพิมพ์เพิ่มให้แคบลง' : ''}` : 'ไม่พบลูกค้าเดิม'}</p>
        <div className="max-h-[188px] overflow-y-auto overscroll-contain divide-y divide-outline-variant">{found.map((c) => (
          <button key={c.id} type="button" onClick={() => choose(() => onPick(c))} className="w-full min-h-[54px] px-3 py-1.5 flex items-center gap-2.5 text-left hover:bg-secondary-container focus-visible:bg-secondary-container focus-visible:outline-offset-[-4px]">
            <Icon name="person" className="text-secondary" /><span className="min-w-0 flex-1"><span className="block truncate text-label-lg">{c.name}</span><span className="block truncate mut">{[c.phone, c.tier].filter(Boolean).join(' • ')}</span>{c.courses.length > 1 && <span className="block mut">{coursesText(c.courses)}</span>}</span><CourseTag courses={c.courses} /></button>))}</div>
        <button type="button" onClick={() => { if (onNew) choose(onNew); else shut(); }} className="w-full min-h-[48px] px-3 py-1.5 flex items-center gap-2.5 text-left text-label-lg border-t-2 border-shining-gold bg-secondary-container focus-visible:outline-offset-[-4px]">
          <Icon name={onNew ? 'person_add' : 'close'} className="text-secondary" /><span className="min-w-0 truncate">{onNew ? `เพิ่ม “${typed}” เป็นลูกค้าใหม่` : 'ไม่ใช่คนเหล่านี้'}</span></button>
      </div>}
      {beside}
    </div>
  );
}

/** ลูกค้าที่เลือกแล้ว */
export const ChosenCustomer = ({ name, detail, isNew, courses = [], onChange }: { name: string; detail?: string; isNew?: boolean; courses?: Customer['courses']; onChange?: () => void }) => (
  <div role="group" aria-label="ลูกค้าที่เลือก" className="flex items-center gap-2.5 min-h-[56px] px-3 py-2 rounded border border-shining-gold bg-secondary-container">
    <Icon name={isNew ? 'person_add' : 'verified'} className="text-secondary" />
    <div className="min-w-0 flex-1 flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-3"><div className="min-w-0 sm:flex-1"><p className="text-label-lg break-words">{name}</p><p className="mut">{[isNew ? 'ลูกค้าใหม่' : 'ลูกค้าเดิม', detail].filter(Boolean).join(' • ')}</p></div><CourseTag courses={courses} /></div>
    {onChange && <Button small aria-label={`เปลี่ยนลูกค้า ${name}`} onClick={onChange}>เปลี่ยน</Button>}
  </div>
);
