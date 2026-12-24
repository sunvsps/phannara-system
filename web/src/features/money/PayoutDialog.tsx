import { Modal } from '../../components/Modal';
import { Button } from '../../components/ui';
import { useAction } from '../../hooks/useAction';
import { api } from '../../lib/api';
import { baht, shortDate } from '../../lib/format';

interface Props { therapist: { id: string; name: string; owed: number }; /** วันที่จ่าย */ day: string; /** วันที่นวด ถ้าจ่ายย้อนหลัง */ forDay?: string }

export function PayoutDialog({ therapist: t, day, forDay }: Props) {
  const act = useAction();
  const pay = (method: 'cash' | 'promptpay') => act(() => api('POST', '/payouts', { day, ...(forDay && { forDay }), therapistId: t.id, amount: t.owed, method }), `บันทึกการจ่ายค่ามือแล้ว\n${t.name} ${baht(t.owed)} ${method === 'cash' ? 'เงินสด' : 'โอน PromptPay'}`);
  return (
    <Modal sub={`ค่ามืองานวันที่ ${shortDate(forDay ?? day)}`} title={`จ่ายค่ามือ ${t.name}`} size="s">
      <div className="p-4 rounded-lg bg-secondary-container border border-shining-gold flex items-center justify-between"><span className="text-title-md">ค้างจ่าย</span><span className="font-mono text-headline-lg tabular-nums">{baht(t.owed)}</span></div>
      <p>บันทึกหลังจากจ่ายเงินให้หมอนวดแล้ว ปุ่มนี้ไม่ได้โอนเงินให้</p>
      <div className="grid gap-2"><Button variant="primary" icon="payments" onClick={() => pay('cash')}>จ่ายเงินสดแล้ว</Button><Button icon="qr_code_2" onClick={() => pay('promptpay')}>โอน PromptPay แล้ว</Button></div>
    </Modal>
  );
}
