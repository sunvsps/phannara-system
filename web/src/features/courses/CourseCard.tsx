import { ConfirmDialog } from '../../components/Modal';
import { Bar, Button, TierPill } from '../../components/ui';
import { useDay } from '../../context/DayContext';
import { useDialog } from '../../context/DialogContext';
import { useIsOwner } from '../../context/SessionContext';
import { useAction } from '../../hooks/useAction';
import { api } from '../../lib/api';
import { METHOD_LABEL } from '../../lib/constants';
import { addDays, baht, shortDate } from '../../lib/format';
import type { Course } from '../../types';

export function CourseCard({ course: k }: { course: Course }) {
  const { today } = useDay();
  const { open } = useDialog();
  const owner = useIsOwner();
  const expired = k.expires < today, soon = !expired && k.expires <= addDays(today, 30);
  return (
    <article className={`card p-4 flex flex-col gap-3 ${expired ? 'bg-surface-container-low' : ''}`}>
      <div className="flex justify-between gap-3"><div className="min-w-0"><h3 className="text-title-md text-primary">{k.customer} {k.phone && <span className="mut">({k.phone})</span>}</h3><p><TierPill tier={k.tier} /> {k.package}</p>
        <p className="mut mt-1">{expired ? <b className="text-error">หมดอายุแล้ว</b> : soon ? <b className="text-secondary">ใกล้หมดอายุ</b> : 'หมดอายุ'} {shortDate(k.expires)} • {k.pay_method ? `${baht(k.price)} ชำระผ่าน ${METHOD_LABEL[k.pay_method]}` : 'คอร์สเดิมก่อนใช้ระบบ'}{!k.service_name && ' • ยังไม่ผูกโปรแกรม ตัดได้ทุกงาน'}</p></div>
        <div className="text-right shrink-0"><div className={`font-mono text-headline-md tabular-nums ${k.remaining ? 'text-secondary' : 'text-error'}`}>{k.remaining}<span className="text-label-sm"> / {k.total}</span></div><div className="mut">ครั้งคงเหลือ</div></div></div>
      <Bar percent={k.remaining / k.total * 100} />
      {owner && <div className="flex flex-wrap gap-2"><Button small icon="remove" aria-label={`ลด 1 ครั้ง ${k.customer} ${k.package}`} disabled={!k.remaining} onClick={() => open(<AdjustDialog course={k} delta={-1} />)}>ลด 1 ครั้ง</Button><Button small icon="add" aria-label={`เติม 1 ครั้ง ${k.customer} ${k.package}`} disabled={k.remaining >= k.total} onClick={() => open(<AdjustDialog course={k} delta={1} />)}>เติม 1 ครั้ง</Button><Button small variant="danger" icon="delete" aria-label={`ลบ ${k.customer} ${k.package}`} className="ml-auto" onClick={() => open(<DeleteCourseDialog course={k} />)}>ลบ</Button></div>}
    </article>
  );
}

function AdjustDialog({ course: k, delta }: { course: Course; delta: 1 | -1 }) {
  const act = useAction();
  const less = delta < 0;
  return (
    <ConfirmDialog title={less ? 'ลดสิทธิ์ 1 ครั้งไหม' : 'เติมสิทธิ์ 1 ครั้งไหม'} confirm={less ? 'ลด 1 ครั้ง' : 'เติม 1 ครั้ง'} onConfirm={() => act(() => api<{ remaining: number }>('POST', `/courses/${k.id}/adjust`, { delta }), (r) => `${less ? 'ลดสิทธิ์แล้ว' : 'เติมสิทธิ์แล้ว'}\n${k.customer} เหลือ ${r.remaining} ครั้ง`)}>
      {k.customer} {k.package} จะเหลือ {k.remaining + delta} ครั้ง{less && <><br /><span className="mut">ถ้าลูกค้ามานวดวันนี้ ให้ตัดคอร์สตอนเก็บเงินแทน หมอนวดจะได้ค่ามือด้วย</span></>}</ConfirmDialog>
  );
}
function DeleteCourseDialog({ course: k }: { course: Course }) {
  const act = useAction();
  return (
    <ConfirmDialog title="ลบคอร์สนี้ไหม" confirm="ลบคอร์ส" danger onConfirm={() => act(() => api<{ voided: boolean }>('DELETE', `/courses/${k.id}`), (r) => `${r.voided ? 'ยกเลิกการขายแล้ว รายรับถูกตัดออก' : 'ปิดคอร์สแล้ว'}\n${k.customer} • ${k.package}`)}>
      {k.customer} {k.package}<br />{k.pay_method && k.remaining === k.total ? `ยังไม่เคยใช้ ถ้าวันที่ขายยังไม่ปิดยอด รายรับ ${baht(k.price)} จะถูกตัดออกด้วย` : 'รายรับที่บันทึกไว้แล้วยังอยู่ แต่ลูกค้าจะใช้คอร์สนี้ไม่ได้อีก'}</ConfirmDialog>
  );
}
