import { useId } from 'react';
import { baht } from '../lib/format';
import { durations, programs, splitName, switchProgram } from '../lib/jobs';
import type { Service } from '../types';

interface Props { services: Service[]; value?: number; onChange: (s: Service) => void; /** ชื่อโปรแกรมเดิมที่ไม่มีในเมนูแล้ว */ fallback?: string }

/** เลือกโปรแกรมเป็นปุ่ม แล้วเลือกเวลาพร้อมราคา */
export function ServicePicker({ services, value, onChange, fallback }: Props) {
  const id = useId();
  const current = services.find((s) => s.id === value);
  return (
    <div className="flex flex-col gap-3">
      <fieldset><legend className="text-label-lg mb-1.5">โปรแกรมนวด <b className="text-error">*</b></legend><div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">{programs(services).map((name) => {
        const { thai, english } = splitName(name);
        return <label key={name} className="pick"><input type="radio" name={`${id}-program`} className="sr-only" checked={current?.name === name} onChange={() => onChange(switchProgram(services, name, current?.minutes))} /><b>{thai}</b>{english && <span>{english}</span>}</label>;
      })}</div></fieldset>
      {current
        ? <fieldset><legend className="text-label-lg mb-1.5">เวลาและราคา <b className="text-error">*</b></legend><div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">{durations(services, current.name).map((s) => <label key={s.id} className="pick"><input type="radio" name={`${id}-minutes`} className="sr-only" checked={s.id === value} onChange={() => onChange(s)} /><b>{s.minutes} นาที</b><span className="font-mono">{baht(s.price)}</span></label>)}</div></fieldset>
        : <p className="mut">ตอนนี้: {fallback}</p>}
    </div>
  );
}
