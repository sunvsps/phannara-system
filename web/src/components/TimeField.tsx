import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { useDialog } from '../context/DialogContext';
import { time } from '../lib/format';
import { Button, Icon } from './ui';

const ITEM = 40; // ความสูงของตัวเลขหนึ่งแถวในวงล้อ ตรงกับ h-10
const motion = (): ScrollBehavior => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
const two = (n: number) => String(n).padStart(2, '0');

interface WheelProps { label: string; items: number[]; value: number; onChange: (v: number) => void }
/** วงล้อหนึ่งแกน หมุนแล้วหยุดตรงเลขไหนคือเลือกเลขนั้น แตะที่เลขหรือใช้ปุ่มลูกศรก็ได้ */
function Wheel({ label, items, value, onChange }: WheelProps) {
  const el = useRef<HTMLDivElement>(null);
  const timer = useRef(0);
  const shown = useRef(false);
  const at = Math.max(0, items.indexOf(value));
  useEffect(() => {
    const w = el.current!;
    if (Math.round(w.scrollTop / ITEM) !== at || !shown.current) {
      if (shown.current && w.scrollTo) w.scrollTo({ top: at * ITEM, behavior: motion() }); else w.scrollTop = at * ITEM;
    }
    shown.current = true;
  }, [at, items.length]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const settle = () => {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const next = items[Math.min(items.length - 1, Math.max(0, Math.round(el.current!.scrollTop / ITEM)))];
      if (next !== value) onChange(next);
    }, 120);
  };
  const key = (e: KeyboardEvent) => {
    const step = { ArrowUp: 1, ArrowDown: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = items[at + step];
    if (next != null) onChange(next);
  };
  return (
    <div ref={el} role="spinbutton" tabIndex={0} aria-label={label} aria-valuenow={value} aria-valuetext={two(value)} aria-valuemin={items[0]} aria-valuemax={items.at(-1)} onScroll={settle} onKeyDown={key} className="wheel">
      {items.map((x) => <div key={x} aria-hidden="true" onClick={() => onChange(x)} className={`h-10 snap-center flex items-center justify-center cursor-pointer tabular-nums ${x === value ? 'text-primary font-semibold' : 'text-on-surface-variant/85'}`}>{two(x)}</div>)}
    </div>
  );
}

interface Props {
  label: string; value: number | null; onChange: (minute: number) => void; required?: boolean; className?: string;
  /** ช่วงที่เลือกได้ เป็นนาทีของวัน เลือกเกินช่วงแล้วจะเด้งกลับมาที่ขอบ */
  min?: number; max?: number; step?: number;
  /** มีปุ่ม "ตอนนี้" */
  now?: number;
  /** ช่องที่เว้นว่างได้: ค่าที่วงล้อเริ่มเมื่อยังว่าง และปุ่มล้าง */
  start?: number; onClear?: () => void;
}
/** ช่องเวลาช่องเดียว แตะแล้วกางวงล้อชั่วโมงกับนาทีแบบ iPhone */
export function TimeField({ label, value, onChange, required, className = '', min = 0, max = 1439, step = 5, now, start = min, onClear }: Props) {
  const id = useId();
  const { touch } = useDialog();
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open) panel.current?.scrollIntoView?.({ block: 'nearest', behavior: motion() }); }, [open]);
  const v = value ?? start, hour = Math.floor(v / 60), minute = v % 60;
  const pick = (m: number) => { touch(); onChange(Math.max(min, Math.min(Math.max(min, max), m))); };
  const from = Math.min(hour, Math.floor(min / 60)), to = Math.max(hour, Math.floor(max / 60));
  const hours = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  // เวลาที่ไม่ลงตัว เช่น 14:17 ต้องยังเห็นในวงล้อ
  const minutes = [...new Set([...Array.from({ length: Math.ceil(60 / step) }, (_, i) => i * step), minute])].sort((a, b) => a - b);
  const toggle = () => { if (!open && value == null) pick(start); setOpen(!open); };
  return (
    <div className={`fld ${className}`}>
      <span id={`${id}-l`}>{label}{required && <b> *</b>}</span>
      <button type="button" data-field={label} id={`${id}-b`} aria-labelledby={`${id}-l ${id}-b`} aria-expanded={open} onClick={toggle} className={`w-full min-h-[44px] px-3 rounded border bg-surface text-left text-[16px] font-normal flex items-center justify-between gap-2 ${open ? 'border-secondary ring-1 ring-secondary' : 'border-outline-variant'}`}>
        <span className={value == null ? 'text-on-surface-variant' : 'tabular-nums'}>{value == null ? 'ยังไม่ใส่' : `${time(value)} น.`}</span><Icon name="schedule" className="text-on-surface-variant" /></button>
      {open && (
        <div ref={panel} role="group" aria-label={`เลือก${label}`} className="scroll-mb-32 rounded-lg border border-outline-variant bg-surface-container-low p-3 flex flex-col gap-3">
          <div className="relative mx-auto w-full max-w-[240px] grid grid-cols-[1fr_auto_1fr] items-center text-[22px] font-normal">
            <span aria-hidden="true" className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-10 rounded bg-secondary-container border border-shining-gold" />
            <Wheel label={`${label} ชั่วโมง`} items={hours} value={hour} onChange={(h) => pick(h * 60 + minute)} /><b aria-hidden="true" className="relative !text-primary">:</b><Wheel label={`${label} นาที`} items={minutes} value={minute} onChange={(m) => pick(hour * 60 + m)} />
          </div>
          <div className="flex gap-2 [&>*]:flex-1">{now != null && <Button small onClick={() => pick(now)}>ตอนนี้ {time(now)}</Button>}{onClear && <Button small onClick={() => { touch(); onClear(); setOpen(false); }}>ล้างเวลา</Button>}<Button small variant="primary" onClick={() => setOpen(false)}>เสร็จ</Button></div>
        </div>)}
    </div>
  );
}
