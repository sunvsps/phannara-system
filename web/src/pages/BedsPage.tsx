import { useSearchParams } from 'react-router-dom';
import { ClosedNotice, DayPicker } from '../components/DayPicker';
import { Button } from '../components/ui';
import { useDay } from '../context/DayContext';
import { BedGrid } from '../features/beds/BedGrid';
import { BedTimeline } from '../features/beds/BedTimeline';
import { BookingButtons } from '../features/booking/BookingButtons';
import { isToday } from '../lib/jobs';

export default function BedsPage() {
  const today = isToday(useDay());
  const [params, setParams] = useSearchParams();
  const live = today && params.get('view') !== 'day';
  const view = (v: 'now' | 'day') => setParams((p) => { if (v === 'day') p.set('view', v); else p.delete('view'); return p; });
  return (
    <>
      <ClosedNotice />
      <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap gap-2">
        {today && <div className="flex"><Button icon="grid_view" active={live} className="!rounded-r-none" onClick={() => view('now')}>ตอนนี้</Button><Button icon="calendar_view_day" active={!live} className="!rounded-l-none" onClick={() => view('day')}>ทั้งวัน</Button></div>}
        <DayPicker /></div><BookingButtons /></div>
      {live ? <BedGrid /> : <BedTimeline />}
    </>
  );
}
