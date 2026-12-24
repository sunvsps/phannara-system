import type { Health } from '../types';

/** flag = null คือยังไม่เคยถามลูกค้า */
export interface HealthDraft { flag: boolean | null; conditions: string[]; note: string; consent?: boolean }

export const toDraft = (h?: Health | null): HealthDraft => (h ? { ...h, conditions: [...h.conditions] } : { flag: null, conditions: [], note: '' });
/** ฟอร์มที่ต้องถามลูกค้า เริ่มที่ "มีข้อควรระวัง" เสมอ ลูกค้าบอกว่าไม่มีค่อยกดว่าไม่มี คนที่เคยไม่ยินยอมให้ถามใหม่ */
export const askHealth = (h?: Health | null): HealthDraft => ({ ...toDraft(h?.flag && h.consent !== false ? h : null), flag: true });
/** ลูกค้าไม่ยินยอม = ส่งแค่ว่ามีข้อควรระวัง ไม่ส่งรายละเอียด */
export const toHealth = (d: HealthDraft): Health => (!d.flag ? { flag: false, conditions: [], note: '' } : d.consent === false ? { flag: true, conditions: [], note: '', consent: false } : { ...d, flag: true });
export const sameHealth = (a: HealthDraft, b: HealthDraft) => JSON.stringify(toHealth(a)) === JSON.stringify(toHealth(b));

export const hasDetail = (d: HealthDraft) => d.conditions.length > 0 || d.note.trim() !== '';
/** ยังบันทึกไม่ได้เพราะอะไร กันการลืมถาม: มีข้อควรระวังต้องบอกว่าอะไร และต้องถามความยินยอมก่อนเก็บ */
export const healthProblem = (d: HealthDraft) => (!d.flag || d.consent === false ? null
  : !hasDetail(d) ? 'ติ๊กข้อควรระวังอย่างน้อย 1 ข้อ หรือกดว่าไม่มีข้อควรระวัง'
    : d.consent ? null : 'ถามลูกค้าก่อนว่ายินยอมให้เก็บข้อมูลสุขภาพไหม');
/** ติ๊กหรือพิมพ์รายละเอียด = มีข้อควรระวัง เอาออกหมดในฟอร์มที่ยังไม่เคยถาม = กลับเป็นยังไม่ได้ถาม */
export function updateHealth(d: HealthDraft, patch: Partial<HealthDraft>, asked: boolean): HealthDraft {
  const next = { ...d, ...patch };
  return { ...next, flag: hasDetail(next) ? true : asked ? next.flag : null };
}
export const healthText = (h: Health | null) => (!h?.flag ? '' : [...h.conditions, h.note].filter(Boolean).join(', ') || 'มีข้อควรระวังด้านสุขภาพ (กรุณาสอบถามเพิ่มเติม)');
