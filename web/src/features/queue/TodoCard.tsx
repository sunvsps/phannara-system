import { useState } from 'react';
import { Button, Icon } from '../../components/ui';
import { useDay } from '../../context/DayContext';
import { useDialog } from '../../context/DialogContext';
import { todoList } from '../../lib/queue';
import { JobMainButton } from '../jobs/JobActions';
import { JobDetailDialog } from '../jobs/JobDetailDialog';

/** งานที่ต้องทำต่อ: ลูกค้าถึงเวลานัด หรืองานใกล้เสร็จ */
export function TodoCard() {
  const { open } = useDialog();
  const [all, setAll] = useState(false);
  const list = todoList(useDay());
  return (
    <section className="lg:col-span-5 gold p-4 flex flex-col gap-2"><h2 className="h2 flex items-center gap-2"><Icon name="notifications_active" className="text-secondary" />ต้องทำต่อไป{list.length > 0 && ` (${list.length})`}</h2>
      {list.slice(0, all ? undefined : 4).map(({ job: j, urgent, says }) => (
        <div key={j.id} className={`rounded border bg-surface p-3 flex items-center justify-between gap-2 ${urgent ? 'border-error' : 'border-outline-variant'}`}>
          <button type="button" className="text-left min-w-0 flex-1 min-h-[40px]" onClick={() => open(<JobDetailDialog job={j} />)}><span className="block text-label-lg text-primary truncate">{j.customer}</span><span className={`block text-label-sm ${urgent ? 'text-error font-semibold' : 'text-on-surface-variant'}`}>{says} • {j.therapist} • {j.bed}</span></button><JobMainButton job={j} small />
        </div>))}
      {!list.length && <p className="text-on-surface-variant py-4 text-center">ไม่มีงานค้าง</p>}
      {list.length > 4 && <Button small icon={all ? 'expand_less' : 'expand_more'} onClick={() => setAll(!all)}>{all ? 'ย่อรายการ' : `ดูอีก ${list.length - 4} คิว`}</Button>}
    </section>
  );
}
