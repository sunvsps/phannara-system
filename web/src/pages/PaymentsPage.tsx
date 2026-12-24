import { ClosedNotice, DayPicker } from '../components/DayPicker';
import { BookingButtons } from '../features/booking/BookingButtons';
import { PaymentLedger } from '../features/jobs/PaymentLedger';

export default function PaymentsPage() {
  return <><ClosedNotice /><div className="flex flex-wrap items-center justify-between gap-3"><DayPicker /><BookingButtons /></div><PaymentLedger /></>;
}
