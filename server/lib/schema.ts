// ชิ้นส่วนของ schema ที่ทุก route ใช้ร่วมกัน: ตรวจข้อมูลที่เข้ามา และเป็น TypeScript type ในตัว
import { Type, type Static, type TProperties, type TSchema } from '@fastify/type-provider-typebox';
import { CONDITIONS } from './constants.ts';
import { AppError } from './errors.ts';

export { Type };
export type { Static };
export const obj = <P extends TProperties>(properties: P) => Type.Object(properties, { additionalProperties: false });
export const optional = Type.Optional;
export const nullable = <T extends TSchema>(t: T) => Type.Union([t, Type.Null()]);
export const text = (maxLength: number, minLength = 0) => Type.String({ maxLength, minLength });
export const int = (minimum: number, maximum: number) => Type.Integer({ minimum, maximum });
export const id = Type.String({ pattern: '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' }); // UUID
export const day = Type.String({ format: 'date' });
export const minute = int(0, 1439);
export const money = int(1, 10_000_000);
export const idParam = { params: obj({ id }) };
export const activeBody = obj({ active: Type.Boolean() });

export const health = obj({ flag: Type.Boolean(), conditions: Type.Array(Type.Enum(CONDITIONS), { maxItems: 10, uniqueItems: true }), note: text(500), consent: optional(Type.Boolean()) });
export type Health = Static<typeof health>;
/** ไม่มีข้อควรระวัง = ไม่เก็บรายละเอียดค้างไว้ รายละเอียดสุขภาพเก็บได้เมื่อลูกค้ายินยอมเท่านั้น ไม่ยินยอม = เก็บแค่ว่าต้องถามก่อนนวด */
export function healthValue(h: Health): Health {
  if (!h.flag) return { flag: false, conditions: [], note: '' };
  if (h.consent === false) return { flag: true, conditions: [], note: '', consent: false };
  const note = h.note.trim();
  if ((h.conditions.length || note) && !h.consent) throw new AppError(400, 'กรุณาถามลูกค้าก่อนว่ายินยอมให้เก็บข้อมูลสุขภาพไหม');
  return { flag: true, conditions: h.conditions, note, ...(h.consent && { consent: true }) };
}
