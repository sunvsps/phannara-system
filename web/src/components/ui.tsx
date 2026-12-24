// ชิ้นเล็กที่ใช้ซ้ำทุกหน้า
import type { ButtonHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';
import { coursesText } from '../lib/format';

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

export const Icon = ({ name, className }: { name: string; className?: string }) => <span className={cx('ic', className)} aria-hidden="true">{name}</span>;

const VARIANT = { plain: '', primary: 'p', gold: 'g', danger: 'red' };
interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> { variant?: keyof typeof VARIANT; small?: boolean; icon?: string; active?: boolean }
export const Button = ({ variant = 'plain', small, icon, active, className, children, type = 'button', ...rest }: ButtonProps) => (
  <button type={type} className={cx('btn', VARIANT[variant], small && 'sm', active && 'on', className)} aria-pressed={active} {...rest}>{icon && <Icon name={icon} />}{children}</button>
);

export const Pill = ({ tone = '', children }: { tone?: '' | 'in' | 'pend' | 'paid' | 'live' | 'next' | 'bad' | 'off'; children: ReactNode }) => <span className={cx('pill', tone)}>{children}</span>;

export const KeyValue = ({ label, className, children }: { label: string; className?: string; children: ReactNode }) => <div className={cx('kv', className)}><span>{label}</span><div>{children}</div></div>;

export const Heading = ({ icon, title, sub }: { icon: string; title: string; sub?: string }) => (
  <div className="flex items-start gap-2"><Icon name={icon} className="text-secondary mt-0.5" /><div><h2 className="h2">{title}</h2>{sub && <p className="mut">{sub}</p>}</div></div>
);

export const Field = ({ label, required, className, children }: { label: string; required?: boolean; className?: string; children: ReactNode }) => (
  <label className={cx('fld', className)}><span>{label}{required && <b> *</b>}</span>{children}</label>
);

export type Option = [value: string | number, label: string];
export const Select = ({ options, ...rest }: { options: Option[] } & SelectHTMLAttributes<HTMLSelectElement>) => <select {...rest}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>;

export const Empty = ({ children }: { children: ReactNode }) => <p className="p-6 text-center text-on-surface-variant">{children}</p>;

/** ตัวเลือกแบบการ์ด กดได้ทั้งใบ */
export const RadioCard = ({ name, checked, onSelect, icon, children }: { name: string; checked: boolean; onSelect: () => void; icon?: string; children: ReactNode }) => (
  <label className="opt"><input type="radio" name={name} checked={checked} onChange={onSelect} />{icon && <Icon name={icon} className="text-secondary" />}<span className="min-w-0">{children}</span></label>
);
/** ตัวเลือกแบบช่องมีไอคอน ไม่โชว์วงกลม ใช้เมื่อมีไม่กี่ตัวเลือก */
export const RadioTile = ({ name, checked, onSelect, icon, row, className, children }: { name: string; checked: boolean; onSelect: () => void; icon: string; row?: boolean; className?: string; children: ReactNode }) => (
  <label className={cx('tile', row && 'row', className)}><input type="radio" className="sr-only" name={name} checked={checked} onChange={onSelect} /><Icon name={icon} /><span className="min-w-0">{children}</span></label>
);
export const Checkbox = ({ checked, onChange, className, children }: { checked: boolean; onChange: (on: boolean) => void; className?: string; children: ReactNode }) => (
  <label className={cx('ck', className)}><input type="checkbox" className="rounded-sm" checked={checked} onChange={(e) => onChange(e.target.checked)} />{children}</label>
);

export const TierPill = ({ tier }: { tier: string }) => (
  <span className={cx('inline-block px-2 py-0.5 rounded-sm text-label-sm border', /Gold|VIP/.test(tier) ? 'bg-secondary-container border-shining-gold text-on-secondary-container' : /Silver/.test(tier) ? 'bg-surface-container-high border-outline' : 'bg-surface-container-low border-outline-variant')}>{tier}</span>
);

/** ลูกค้ามีคอร์สที่ยังใช้ได้ มีหลายคอร์สบอกจำนวนคอร์ส หน้าที่ใช้ต้องมีที่ดูชื่อคอร์สด้วย เพราะ iPad ไม่เห็น title */
export const CourseTag = ({ courses }: { courses: { package: string; remaining: number }[] }) => courses.length > 0 && (
  <span title={coursesText(courses)} className="inline-flex items-center gap-1 shrink-0 px-2 py-0.5 rounded-sm text-label-sm whitespace-nowrap border bg-secondary-container border-shining-gold text-on-secondary-container">
    <Icon name="card_membership" className="text-[16px]" />{courses.length > 1 ? `มี ${courses.length} คอร์ส` : `คอร์ส เหลือ ${courses[0].remaining}`}</span>
);

export const SearchBox = ({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) => (
  <label className="relative block w-full sm:w-[320px]"><span className="sr-only">{placeholder}</span><Icon name="search" className="absolute left-3 top-3 text-on-surface-variant" /><input type="search" className="!pl-10" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} /></label>
);
/** แถบสัดส่วน 0–100 */
export const Bar = ({ percent, className = 'h-2' }: { percent: number; className?: string }) => (
  <span className={cx('block rounded-full bg-surface-container overflow-hidden', className)}><span className="block h-full rounded-full bg-shining-gold" style={{ width: `${percent}%` }} /></span>
);
