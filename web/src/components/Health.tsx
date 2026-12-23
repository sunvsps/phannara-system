import { useState } from 'react';
import { useDay } from '../context/DayContext';
import { healthText, updateHealth, type HealthDraft } from '../lib/health';
import type { Health } from '../types';
import { Checkbox, Icon } from './ui';

interface FormProps { value: HealthDraft; onChange: (v: HealthDraft) => void; /** false = ฟอร์มที่ไม่บังคับถาม ถ้าไม่แตะจะยังนับว่ายังไม่ได้ถาม */ required?: boolean }

export function HealthForm({ value, onChange, required = true }: FormProps) {
  const { conditions } = useDay();
  const [known] = useState(value.flag !== null);
  const asked = required || known;
  const update = (patch: Partial<HealthDraft>) => onChange(updateHealth(value, patch, asked));
  return (
    <section className="sec">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1"><b className="text-title-md">ข้อมูลสุขภาพและข้อควรระวัง (Health Screening)</b>
        <span aria-live="polite" data-testid="health-status">{value.flag
          ? <span className="text-error font-semibold inline-flex items-center gap-1.5"><Icon name="warning" className="text-[18px]" />มีข้อควรระวัง{value.conditions.length > 0 && ` ${value.conditions.length} ข้อ`}</span>
          : value.flag === null && !asked ? <span className="mut">ยังไม่ได้ถามลูกค้า ระบบจะถามตอนเช็คอิน</span>
            : <span className="text-tertiary font-semibold inline-flex items-center gap-1.5"><Icon name="verified_user" className="text-[18px]" />ไม่มีข้อควรระวัง</span>}</span></div>
      <p className="mut">ติ๊กเฉพาะข้อที่ลูกค้ามี ถ้าไม่มีไม่ต้องติ๊ก</p>
      <div className="flex flex-col gap-2 pt-2 border-t border-outline-variant">
        <div className="grid sm:grid-cols-2 gap-x-3">{conditions.map((c) => <Checkbox key={c} className="text-body-md font-normal" checked={value.conditions.includes(c)} onChange={(on) => update({ conditions: on ? [...value.conditions, c] : value.conditions.filter((x) => x !== c) })}>{c}</Checkbox>)}</div>
        <input maxLength={500} aria-label="รายละเอียดเพิ่มเติม" value={value.note} onChange={(e) => update({ note: e.target.value })} placeholder="รายละเอียดข้อควรระวัง เช่น เลี่ยงไหล่ซ้าย" />
      </div>
    </section>
  );
}

export function HealthBox({ health }: { health: Health | null }) {
  if (!health) return <p className="text-body-md text-on-surface-variant">ยังไม่ได้กรอก ระบบจะถามตอนเช็คอิน</p>;
  if (!health.flag) return <span className="inline-flex items-center gap-1.5 self-start px-3 py-1.5 rounded-full bg-tertiary-container text-on-tertiary-container text-label-lg"><Icon name="verified_user" className="text-[18px]" />ไม่มีข้อควรระวัง</span>;
  return <div className="flex flex-col gap-1.5"><span className="inline-flex items-center gap-1.5 self-start px-2.5 py-1 rounded-sm bg-error text-white text-label-sm"><Icon name="warning" className="text-[16px]" />พบข้อควรระวังเฉพาะจุด</span><p className="text-body-lg text-error font-semibold">{healthText(health)}</p></div>;
}
