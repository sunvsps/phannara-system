import { Icon } from '../../components/ui';
import { METHOD_LABEL, METHODS } from '../../lib/constants';
import { baht, timestamp } from '../../lib/format';
import type { Accounts } from '../../types';

/** แถบบอกว่าวันนี้ปิดยอดแล้ว ใครปิด และเงินตรงไหม */
export function CloseStatus({ accounts: { closing: c }, when }: { accounts: Accounts; when: string }) {
  if (!c) return null;
  const off = METHODS.filter((m) => c.counted[m] !== c.expected[m]);
  return (
    <div className="rounded-lg border border-tertiary/40 bg-tertiary-container p-3 px-4 flex flex-wrap items-center gap-2 text-label-lg text-on-tertiary-container"><Icon name="lock" />
      <span>ปิดยอด{when} แล้ว โดย {c.closed_by} {timestamp(c.closed_at)} น. • {off.length ? off.map((m, i) => <span key={m}>{i > 0 && ' • '}<b className="text-error">{METHOD_LABEL[m]}{c.counted[m] < c.expected[m] ? 'ขาด' : 'เกิน'} {baht(Math.abs(c.counted[m] - c.expected[m]))}</b></span>) : 'เงินตรงทุกช่องทาง'}{c.note && ` • ${c.note}`}</span></div>
  );
}
