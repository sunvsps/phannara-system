import { Modal } from '../../components/Modal';
import { useDay } from '../../context/DayContext';
import { useDialog } from '../../context/DialogContext';
import { baht, time } from '../../lib/format';
import { CollectDialog } from '../jobs/CollectDialog';

/** เลือกลูกค้าที่จะจ่ายเงิน */
export function ReceiveDialog() {
  const { open } = useDialog();
  const jobs = useDay().jobs.filter((j) => j.status === 'in');
  return (
    <Modal sub="แตะลูกค้าที่จะจ่ายเงิน" title="รับเงินจากใคร" size="s">
      {jobs.length ? jobs.map((j) => <button key={j.id} type="button" className="card p-4 text-left flex items-center justify-between gap-3 hover:bg-surface-container-low" onClick={() => open(<CollectDialog job={j} />)}><span className="min-w-0"><b className="text-title-md">{j.customer}</b><br /><span className="mut">{time(j.start_min)} • {j.service_name} • {j.therapist}</span></span><b className="num">{baht(j.price)}</b></button>)
        : <p className="text-body-lg">ตอนนี้ไม่มีงานที่รอเก็บเงิน งานที่จองไว้ต้องเช็คอินก่อน</p>}
    </Modal>
  );
}
