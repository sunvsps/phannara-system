import { DayPicker } from '../components/DayPicker';
import { Heading } from '../components/ui';
import { useDay } from '../context/DayContext';
import { useIsOwner } from '../context/SessionContext';
import { MonthTimes } from '../features/timecard/MonthTimes';
import { PunchCard } from '../features/timecard/PunchCard';
import { isToday } from '../lib/jobs';

/** ตอกบัตรเข้าและออกงานของหมอนวด */
export default function TimecardPage() {
  const d = useDay();
  const owner = useIsOwner();
  const here = d.therapists.filter((t) => t.arrived != null && t.left_at == null).length;
  return (
    <>
      {isToday(d) ? <>
        <Heading icon="badge" title={`อยู่ที่ร้านตอนนี้ ${here} จาก ${d.therapists.length} คน`} sub="ตอกเข้าเมื่อหมอมาถึงร้าน เวลาเข้าใช้เรียงคิวของวันนี้" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">{d.therapists.map((t) => <PunchCard key={t.id} therapist={t} />)}</div>
      </> : <><DayPicker /><p className="gold p-4">ตอกบัตรได้เฉพาะวันนี้ กด "กลับมาวันนี้" ก่อน</p></>}
      {owner && <MonthTimes />}
    </>
  );
}
