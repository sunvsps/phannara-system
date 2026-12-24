import { Button } from '../../components/ui';
import { useDay } from '../../context/DayContext';
import { useDialog } from '../../context/DialogContext';
import { useNotice } from '../../context/NoticeContext';
import { useAction } from '../../hooks/useAction';
import { api } from '../../lib/api';
import { blockerOf, isToday } from '../../lib/jobs';
import type { Job } from '../../types';
import { CheckInDialog } from './CheckInDialog';
import { CollectDialog } from './CollectDialog';

/** ปุ่มหลักของงานตามสถานะ: เช็คอิน → เริ่มนวด → เก็บเงิน */
export function JobMainButton({ job: j, small, className }: { job: Job; small?: boolean; className?: string }) {
  const d = useDay();
  const { open } = useDialog();
  const { notify } = useNotice();
  const act = useAction();
  if (d.closed) return null;
  if (j.status === 'in') return <Button variant="primary" icon="payments" aria-label={`เก็บเงิน ${j.customer}`} small={small} className={className} onClick={() => open(<CollectDialog job={j} />)}>เก็บเงิน</Button>;
  if (j.status !== 'pend' || !isToday(d)) return null;
  const here = j.here_min != null;
  const start = () => {
    const busy = blockerOf(d.jobs, j);
    if (busy && here) return notify(`${busy.therapist_id === j.therapist_id ? busy.therapist : busy.bed} ยังมีงานของ ${busy.customer} อยู่ เก็บเงินงานนั้นก่อน แล้วค่อยเริ่มนวด`, 'bad');
    if (j.health) return void act(() => api('POST', `/jobs/${j.id}/checkin`, {}), `${j.customer} เริ่มนวดแล้ว`);
    open(<CheckInDialog job={j} />);
  };
  return <Button variant="gold" aria-label={`${here ? 'เริ่มนวด' : 'เช็คอิน'} ${j.customer}`} icon={here ? 'play_arrow' : 'how_to_reg'} small={small} className={className} onClick={start}>{here ? 'เริ่มนวด' : 'เช็คอิน'}</Button>;
}
