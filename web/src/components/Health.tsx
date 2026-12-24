import { useId, useState } from 'react';
import { useDay } from '../context/DayContext';
import { hasDetail, healthText, updateHealth, type HealthDraft } from '../lib/health';
import type { Health } from '../types';
import { Checkbox, Icon, RadioCard } from './ui';

interface FormProps { value: HealthDraft; onChange: (v: HealthDraft) => void; /** false = ฟอร์มที่ไม่บังคับถาม ถ้าไม่แตะจะยังนับว่ายังไม่ได้ถาม */ required?: boolean }

export function HealthForm({ value, onChange, required = true }: FormProps) {
  const { conditions } = useDay();
  const name = useId();
  const [known] = useState(value.flag !== null);
  const update = (patch: Partial<HealthDraft>) => onChange(updateHealth(value, patch, required || known));
  const none = value.flag === false, count = value.conditions.length;
  const askConsent = value.flag === true && hasDetail(value) && value.consent === undefined; // เหลือแค่ถามความยินยอม ให้พาไปตรงนั้น
  return (
    <section data-field={askConsent ? undefined : 'health'} className="sec" role="group" aria-label="ข้อมูลสุขภาพและข้อควรระวัง">
      <b className="text-title-md">ข้อมูลสุขภาพและข้อควรระวัง (Health Screening){required && <span className="text-error"> *</span>}</b>
      <div className="grid grid-cols-2 gap-2">
        <RadioCard name={name} checked={value.flag === true} onSelect={() => onChange({ ...value, flag: true })}>มีข้อควรระวัง</RadioCard>
        <RadioCard name={name} checked={none} onSelect={() => onChange({ ...value, flag: false })}>ไม่มีข้อควรระวัง</RadioCard>
      </div>
      <p aria-live="polite" data-testid="health-status" className={count ? 'text-label-lg text-error' : 'mut'}>{none ? 'ลูกค้าแจ้งว่าไม่มีข้อควรระวัง' : value.consent === false ? 'มีข้อควรระวัง แต่ลูกค้าไม่ให้เก็บรายละเอียด' : count ? `มีข้อควรระวัง ${count} ข้อ` : value.flag === null ? 'ยังไม่ได้ถามลูกค้า ระบบจะถามตอนเช็คอิน' : 'ถามลูกค้าแล้วติ๊กข้อที่มี'}</p>
      {!none && value.consent !== false && <div className="flex flex-col gap-2 pt-2 border-t border-outline-variant">
        <div className="grid sm:grid-cols-2 gap-x-3">{conditions.map((c) => <Checkbox key={c} className="text-body-md font-normal" checked={value.conditions.includes(c)} onChange={(on) => update({ conditions: on ? [...value.conditions, c] : value.conditions.filter((x) => x !== c) })}>{c}</Checkbox>)}</div>
        <input maxLength={500} aria-label="รายละเอียดเพิ่มเติม" value={value.note} onChange={(e) => update({ note: e.target.value })} placeholder="รายละเอียดข้อควรระวัง เช่น เลี่ยงไหล่ซ้าย" />
      </div>}
      {value.flag && <div role="radiogroup" data-field={askConsent ? 'health' : undefined} aria-label="ความยินยอมเก็บข้อมูลสุขภาพ" className="flex flex-col gap-2 pt-2 border-t border-outline-variant">
        <p className="text-body-md">ถามลูกค้า: <b>ยินยอมให้ร้านเก็บข้อมูลสุขภาพนี้ไว้ เพื่อให้หมอนวดดูแลอย่างปลอดภัยไหม</b> ขอให้ลบได้ทุกเมื่อ</p>
        <div className="grid grid-cols-2 gap-2">
          <RadioCard name={`${name}-consent`} checked={value.consent === true} onSelect={() => onChange({ ...value, consent: true })}>ยินยอม</RadioCard>
          <RadioCard name={`${name}-consent`} checked={value.consent === false} onSelect={() => onChange({ ...value, consent: false })}>ไม่ยินยอม</RadioCard>
        </div>
        {value.consent === false && <p className="text-label-lg text-error">ระบบจะไม่เก็บรายละเอียด แจ้งหมอนวดด้วยตัวเองก่อนเริ่มนวด</p>}
      </div>}
    </section>
  );
}

export function HealthBox({ health }: { health: Health | null }) {
  if (!health) return <p className="text-body-md text-on-surface-variant">ยังไม่ได้กรอก ระบบจะถามตอนเช็คอิน</p>;
  if (!health.flag) return <span className="inline-flex items-center gap-1.5 self-start px-3 py-1.5 rounded-full bg-tertiary-container text-on-tertiary-container text-label-lg"><Icon name="verified_user" className="text-[18px]" />ไม่มีข้อควรระวัง</span>;
  return <div className="flex flex-col gap-1.5"><span className="inline-flex items-center gap-1.5 self-start px-2.5 py-1 rounded-sm bg-error text-white text-label-sm"><Icon name="warning" className="text-[16px]" />พบข้อควรระวังเฉพาะจุด</span><p className="text-body-lg text-error font-semibold">{healthText(health)}</p></div>;
}
