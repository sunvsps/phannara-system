import { Button } from '../../components/ui';
import { useDay } from '../../context/DayContext';
import { useDialog } from '../../context/DialogContext';
import { isToday } from '../../lib/jobs';
import { BookingDialog } from './BookingDialog';

export function BookingButtons() {
  const d = useDay();
  const { open } = useDialog();
  if (d.day < d.today || d.closed) return null;
  return (
    <div className="flex gap-2 max-sm:w-full max-sm:[&>*]:flex-1">
      <Button icon="event" onClick={() => open(<BookingDialog source="booking" />)}>ลงคิวล่วงหน้า</Button>
      {isToday(d) && <Button variant="primary" icon="person_add" onClick={() => open(<BookingDialog source="walkin" />)}>ลูกค้า Walk-in</Button>}
    </div>
  );
}
