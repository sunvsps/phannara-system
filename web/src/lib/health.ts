import type { Health } from '../types';

/** flag = null คือยังไม่เคยถามลูกค้า */
export interface HealthDraft { flag: boolean | null; conditions: string[]; note: string }

export const toDraft = (h?: Health | null): HealthDraft => (h ? { flag: h.flag, conditions: [...h.conditions], note: h.note } : { flag: null, conditions: [], note: '' });
export const toHealth = (d: HealthDraft): Health => ({ ...d, flag: d.flag ?? false });
export const sameHealth = (a: HealthDraft, b: HealthDraft) => JSON.stringify(toHealth(a)) === JSON.stringify(toHealth(b));

/** ติ๊กหรือพิมพ์รายละเอียด = มีข้อควรระวัง ไม่ติ๊กอะไรเลย = ไม่มี (หรือยังไม่ได้ถาม ถ้าเป็นฟอร์มที่ไม่บังคับ) */
export function updateHealth(d: HealthDraft, patch: Partial<HealthDraft>, asked: boolean): HealthDraft {
  const next = { ...d, ...patch };
  return { ...next, flag: next.conditions.length > 0 || next.note.trim() !== '' ? true : asked ? false : null };
}
export const healthText = (h: Health | null) => (!h?.flag ? '' : [...h.conditions, h.note].filter(Boolean).join(', ') || 'มีข้อควรระวังด้านสุขภาพ (กรุณาสอบถามเพิ่มเติม)');
