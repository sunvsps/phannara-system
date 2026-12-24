import { useState } from 'react';
import { HealthForm } from '../../components/Health';
import { Modal } from '../../components/Modal';
import { Button } from '../../components/ui';
import { useDay } from '../../context/DayContext';
import { useNotice } from '../../context/NoticeContext';
import { useAction } from '../../hooks/useAction';
import { api } from '../../lib/api';
import { focusField } from '../../lib/focusField';
import { time } from '../../lib/format';
import { askHealth, healthProblem, toHealth } from '../../lib/health';
import { blockerOf } from '../../lib/jobs';
import type { Job } from '../../types';

export function CheckInDialog({ job: j }: { job: Job }) {
  const busy = blockerOf(useDay().jobs, j);
  const [health, setHealth] = useState(() => askHealth(j.known_health));
  const act = useAction();
  const { notify } = useNotice();
  const problem = healthProblem(health);
  const save = (wait: boolean) => (problem ? (notify(problem, 'bad'), focusField('health')) : act(() => api('POST', `/jobs/${j.id}/checkin`, { health: toHealth(health), ...(wait && { wait }) }), `${j.customer} ${wait ? 'มาถึงแล้ว' : 'เริ่มนวดแล้ว'}${health.flag ? ' มีข้อควรระวัง' : ''}`));
  return (
    <Modal sub="เช็คอินลูกค้า" title={j.customer} foot={busy
      ? <Button variant="primary" icon="how_to_reg" className="max-sm:flex-1" onClick={() => save(true)}>บันทึกว่ามาถึงแล้ว</Button>
      : <><Button onClick={() => save(true)}>มาถึงแล้ว ยังไม่เริ่ม</Button><Button variant="primary" icon="play_arrow" className="max-sm:flex-1" onClick={() => save(false)}>บันทึกและเริ่มนวด</Button></>}>
      <p className="text-body-lg">{j.service_name} ({j.minutes} นาที) • {time(j.start_min)} • {j.therapist} • {j.bed}</p>
      {busy && <p className="gold p-3 text-label-lg">{busy.therapist_id === j.therapist_id ? busy.therapist : busy.bed} ยังมีงานของ {busy.customer} ถึง {time(busy.end_min)} บันทึกว่าลูกค้ามาถึงแล้วไว้ก่อนได้</p>}
      {j.known_health?.flag && <p className="gold p-3 text-label-lg">ครั้งก่อนลูกค้าแจ้งข้อควรระวังไว้ ติ๊กให้แล้ว ถามอีกครั้งว่ายังมีอยู่ไหม</p>}
      <HealthForm value={health} onChange={setHealth} />
    </Modal>
  );
}
