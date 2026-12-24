import { TherapistFace } from '../../components/Therapist';
import { Button, Icon } from '../../components/ui';
import { useDay } from '../../context/DayContext';
import { useDialog } from '../../context/DialogContext';
import { time } from '../../lib/format';
import { nextUp, type QueueRow } from '../../lib/queue';
import { BookingDialog } from '../booking/BookingDialog';

/** ใครคิวถัดไป พร้อมปุ่มรับลูกค้า */
export function NextUpCard({ rows }: { rows: QueueRow[] }) {
  const { open } = useDialog();
  const { line, first, woman } = nextUp(useDay(), rows);
  const others = line.filter((r) => r !== first);
  return (
    <section aria-label="คิวถัดไป" className="lg:col-span-7 rounded-lg bg-primary text-on-primary border border-shining-gold p-4 sm:p-5 flex flex-col gap-4">
      {first ? <>
        <div className="flex items-center gap-4"><TherapistFace therapist={first.therapist} className="w-20 h-20 sm:w-24 sm:h-24 rounded-full border-2 border-shining-gold shrink-0" />
          <div className="min-w-0"><p className="text-label-lg text-[#F0CF8E]">คิวถัดไป</p><h2 className="text-[26px] leading-9 font-semibold">{first.therapist.name} ({first.therapist.nick})</h2><p className="text-body-lg">{first.says} • รับแล้ว {first.count} งาน</p>
            {first.booked && <p className="text-label-lg text-[#F0CF8E]">มีคิวจอง {time(first.booked.start_min)} รับงานได้ไม่เกิน {first.room} นาที</p>}</div></div>
        {first.therapist.gender === 'M' && <p className="flex items-center gap-2 rounded bg-white/10 px-3 py-2 text-body-md"><Icon name="woman" className="text-shining-gold" /><span>ลูกค้าผู้หญิง: {woman ? <><b>{woman.therapist.name}</b> {woman.says}</> : 'ยังไม่มีหมอหญิงว่าง ถามลูกค้าก่อน'}</span></p>}
      </> : <div><p className="text-label-lg text-[#F0CF8E]">คิวถัดไป</p><h2 className="text-[26px] leading-9 font-semibold">ยังไม่มีหมอนวดว่าง</h2><p className="text-body-lg">{line.length ? line.slice(0, 2).map((r) => `${r.therapist.name} ${r.says}`).join(' • ') : 'กดลงเวลาถึงร้านในตารางด้านล่างก่อน'}</p></div>}
      {others.length > 0 && <div className="flex flex-wrap gap-2">{others.map((r) => <span key={r.therapist.id} className="inline-flex items-center gap-2 rounded-full bg-white/10 pl-1 pr-3 py-1 text-label-sm"><TherapistFace therapist={r.therapist} className="w-8 h-8 rounded-full" /><span><b>{r.no}. {r.therapist.name}</b> {r.says}</span></span>)}</div>}
      <div className="grid sm:grid-cols-2 gap-2 mt-auto">
        <Button icon="person_add" className="!bg-shining-gold !text-on-primary-container !border-shining-gold !min-h-[52px] text-title-md" onClick={() => open(<BookingDialog source="walkin" />)}>รับลูกค้า Walk-in</Button>
        <Button icon="event" className="!bg-transparent !text-on-primary !border-shining-gold !min-h-[52px]" onClick={() => open(<BookingDialog source="booking" />)}>ลงคิวล่วงหน้า</Button></div>
    </section>
  );
}
