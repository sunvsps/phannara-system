import { useEffect, useRef } from 'react';
import { Button, Icon, KeyValue } from '../../components/ui';
import { useDay } from '../../context/DayContext';
import { baht, isPartialPhone, shortDate, sum, time } from '../../lib/format';
import { healthText, toHealth } from '../../lib/health';
import type { Gender } from '../../types';
import type { Booking, Source } from './useBooking';

const GENDER: Record<Gender, string> = { F: 'หญิง', M: 'ชาย', O: 'อื่นๆ' };

/** หน้าสรุปให้ตรวจก่อนบันทึก ยังไม่มีอะไรถูกบันทึกจนกว่าจะกดยืนยัน */
export function BookingSummary({ booking: b, source, onEdit }: { booking: Booking; source: Source; onEdit: (i: number) => void }) {
  const d = useDay();
  const top = useRef<HTMLParagraphElement>(null);
  useEffect(() => { top.current?.focus(); const box = top.current?.closest('dialog'); if (box) box.scrollTop = 0; }, []);
  return (
    <>
      <p ref={top} tabIndex={-1} className="text-body-lg outline-none">ยังไม่ได้บันทึก ตรวจข้อมูลกับลูกค้าก่อนกดยืนยัน</p>
      {b.all.map((g, i) => {
        const r = b.results[i], service = d.services.find((s) => s.id === g.serviceId), warning = healthText(toHealth(g.health));
        return (
          <section key={i} aria-label={`สรุปของ ${g.customer.trim()}`} className="rounded-lg border border-shining-gold bg-surface-container-low p-4 flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0"><h3 className="text-title-md text-primary break-words">{g.customer.trim()}</h3><p className="mut">{GENDER[g.gender]} • {g.phone.trim() || 'ไม่ได้ใส่เบอร์'}</p>
                {isPartialPhone(g.phone) && <p className="text-label-sm text-error">เบอร์ไม่ครบ ตรวจอีกครั้ง</p>}</div>
              <Button small icon="edit" aria-label={`แก้ไขข้อมูลของ ${g.customer.trim()}`} onClick={() => onEdit(i)}>แก้ไข</Button>
            </div>
            <div className="grid sm:grid-cols-2 gap-x-6 gap-y-2">
              <KeyValue label="โปรแกรมนวด"><b>{service?.name ?? '-'}</b>{service && <span className="mut block">{service.minutes} นาที</span>}</KeyValue>
              <KeyValue label="วันและเวลา"><b>{shortDate(b.day)}{r && !r.error && ` ${time(r.start)}–${time(r.end)} น.`}</b>{r?.wait > 0 && <span className="mut block">รอ {r.wait} นาที</span>}</KeyValue>
              {r?.error ? <p className="sm:col-span-2 text-error font-semibold">{r.error}</p> : r && <>
                <KeyValue label="หมอนวด"><b>{r.therapist}</b><span className="mut block">{g.therapistId ? 'ลูกค้าขอ' : 'ตามลำดับคิว'}{r.ask && g.acceptMale && ' • ลูกค้ารับหมอนวดชายได้'}</span></KeyValue>
                <KeyValue label="จุดบริการ"><b>{r.bed}</b></KeyValue>
                <KeyValue label="ราคา"><b className="num">{baht(r.price)}</b></KeyValue></>}
              {g.note.trim() && <KeyValue label="หมายเหตุ">{g.note.trim()}</KeyValue>}
            </div>
            {source === 'booking' ? <p className="mut">ข้อควรระวังด้านสุขภาพ: ถามตอนเช็คอิน</p>
              : warning ? <p className="flex items-start gap-2 text-error font-semibold"><Icon name="warning" className="text-[20px]" /><span>ข้อควรระวัง: {warning}</span></p>
                : <p className="flex items-center gap-2 text-tertiary"><Icon name="verified" className="text-[20px]" />ไม่มีข้อควรระวัง</p>}
          </section>
        );
      })}
      {b.all.length > 1 && b.ready && <p className="flex justify-between text-title-md"><span>รวม {b.all.length} คน</span><b className="num">{baht(sum(b.results, (r) => r.price))}</b></p>}
    </>
  );
}
