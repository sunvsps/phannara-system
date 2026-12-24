import { ClosedNotice, DayPicker } from '../components/DayPicker';
import { Icon } from '../components/ui';
import { useDay } from '../context/DayContext';
import { BookingButtons } from '../features/booking/BookingButtons';
import { NextUpCard } from '../features/queue/NextUpCard';
import { QueueTable } from '../features/queue/QueueTable';
import { TodoCard } from '../features/queue/TodoCard';
import { isToday } from '../lib/jobs';
import { queueRows } from '../lib/queue';

const RULES = [
  ['login', '1. ลำดับเข้างาน & จำนวนรอบ', 'งานน้อยกว่าได้คิวก่อน เท่ากันดูเวลาถึงร้าน นับคนที่เสร็จใน 10 นาทีด้วย'],
  ['payments', '2. สิทธิ์งานราคาสูงกว่า', 'ลูกค้ามาพร้อมกัน คิวต้นได้โปรแกรมราคาสูงกว่าก่อน'],
  ['woman', '3. หญิงคู่หญิง', 'ลูกค้าผู้หญิงจัดคู่กับหมอนวดหญิงเป็นหลัก'],
  ['bolt', '4. ข้อยกเว้นคิว', 'ลูกค้าระบุหมอ (นับเป็นรอบ) หรือต้องรอนานเกิน 10 นาที'],
];

export default function QueuePage() {
  const d = useDay();
  const rows = queueRows(d);
  const live = isToday(d) && !d.closed;
  return (
    <>
      <ClosedNotice />
      <div className="flex flex-wrap items-center justify-between gap-3"><DayPicker />{!live && <BookingButtons />}</div>
      {live && <div className="grid lg:grid-cols-12 gap-4"><NextUpCard rows={rows} /><TodoCard /></div>}
      <QueueTable rows={rows} />
      <p className="mut">กดที่ช่องงานเพื่อดูรายละเอียด เช็คอิน หรือเก็บเงิน<span className="max-md:hidden"> • เลื่อนช่องงานไปด้านข้างเพื่อดูงานอื่น</span></p>
      <details className="gold"><summary className="p-4 text-label-lg text-primary cursor-pointer">กติกาจัดคิว 4 ข้อ</summary><div className="p-4 pt-0 grid md:grid-cols-2 lg:grid-cols-4 gap-4">{RULES.map(([icon, title, text]) => <div key={icon} className="flex items-start gap-2"><Icon name={icon} className="text-secondary" /><div><div className="text-label-lg text-primary">{title}</div><p className="text-body-md text-on-surface-variant">{text}</p></div></div>)}</div></details>
    </>
  );
}
