import { Button, Empty, Heading } from '../../components/ui';
import { useDialog } from '../../context/DialogContext';
import { METHOD_LABEL } from '../../lib/constants';
import { baht } from '../../lib/format';
import type { Accounts } from '../../types';
import { DeleteEntryDialog, ExpenseDialog } from './ExpenseDialog';

interface Props { accounts: Accounts; when: string; editable: boolean }

export function ExpenseList({ accounts: a, when, editable }: Props) {
  const { open } = useDialog();
  return (
    <section className="card overflow-hidden">
      <div className="p-4 flex flex-wrap items-center justify-between gap-2"><Heading icon="receipt_long" title={`รายจ่าย ${when}`} sub={editable && a.expenses.length ? 'กดที่รายการเพื่อแก้' : ''} /><div className="flex items-center gap-3"><b className="num text-error">{baht(-a.expense)}</b>{editable && <Button variant="gold" small icon="add" onClick={() => open(<ExpenseDialog day={a.day} />)}>เพิ่ม</Button>}</div></div>
      <div className="rows border-t border-outline-variant">{a.expenses.length ? a.expenses.map((x) => (
        <div key={x.id} className="p-4 flex items-center justify-between gap-2">
          <button type="button" className="text-left min-w-0 flex-1 min-h-[44px]" disabled={!editable} onClick={() => open(<ExpenseDialog day={a.day} expense={x} />)}><span className="block text-label-lg break-words">{x.title}</span><span className="mut">{x.category} • {METHOD_LABEL[x.method]}</span></button>
          <div className="flex items-center gap-2"><b className="num text-error">{baht(-x.amount)}</b>{editable && <Button small aria-label={`ลบ ${x.title}`} onClick={() => open(<DeleteEntryDialog kind="expenses" id={x.id} label={x.title} amount={x.amount} />)}>ลบ</Button>}</div></div>)) : <Empty>ยังไม่มีรายจ่าย</Empty>}</div>
    </section>
  );
}
