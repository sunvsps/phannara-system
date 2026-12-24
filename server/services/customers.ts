import type { Tx } from '../lib/db.ts';
import { AppError } from '../lib/errors.ts';
import { healthValue, type Health } from '../lib/schema.ts';

const digits = (s = '') => s.replace(/\D/g, '');
interface Guest { customer: string; gender: string; customerId?: string; phone?: string; health?: Health }

/** หาลูกค้าเดิมจากที่เลือกไว้ หรือเบอร์+ชื่อที่ตรงกัน ถ้าไม่มีให้สร้างใหม่ คืนข้อมูลสุขภาพที่ควรใช้กับงานนี้ */
export async function customerFor(tx: Tx, x: Guest, walkin: boolean) {
  const name = x.customer.trim(), phone = x.phone?.trim() ?? '';
  let known: { id: string; phone: string; health: unknown } | null | undefined;
  if (x.customerId) {
    known = await tx.customer.findUnique({ where: { id: x.customerId } });
    if (!known) throw new AppError(400, 'ไม่พบลูกค้าคนนี้');
  } else if (digits(phone).length >= 8) {
    [known] = await tx.$queryRaw<{ id: string; phone: string; health: Health | null }[]>`SELECT id, phone, health FROM customers WHERE regexp_replace(phone, '\\D', '', 'g') = ${digits(phone)} AND lower(name) = lower(${name}) LIMIT 1`;
  }
  // พิมพ์ชื่อเองโดยไม่ได้เลือกลูกค้าเดิม หน้าจอจึงไม่ได้เตือน: ห้ามให้ "ไม่มี" ทับข้อควรระวังที่เคยบันทึกไว้
  const before = known?.health as Health | null | undefined;
  const health = !x.customerId && before?.flag && x.health && !x.health.flag ? before : x.health && healthValue(x.health);
  if (known) {
    await tx.customer.update({ where: { id: known.id }, data: { ...(health && { health }), ...(!known.phone && { phone }) } });
    return { customerId: known.id, health };
  }
  const created = await tx.customer.create({ data: { name, phone, gender: x.gender, tier: walkin ? 'Walk-in Guest' : 'Standard Guest', ...(health && { health }) } });
  return { customerId: created.id, health };
}
