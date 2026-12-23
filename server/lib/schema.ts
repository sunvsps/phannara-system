// ชิ้นส่วนของ schema ที่ทุก route ใช้ร่วมกัน: ตรวจข้อมูลที่เข้ามา และเป็น TypeScript type ในตัว
import { Type, type Static, type TProperties, type TSchema } from '@fastify/type-provider-typebox';
import { CONDITIONS } from './constants.ts';

export { Type };
export type { Static };
export const obj = <P extends TProperties>(properties: P) => Type.Object(properties, { additionalProperties: false });
export const optional = Type.Optional;
export const nullable = <T extends TSchema>(t: T) => Type.Union([t, Type.Null()]);
export const text = (maxLength: number, minLength = 0) => Type.String({ maxLength, minLength });
export const int = (minimum: number, maximum: number) => Type.Integer({ minimum, maximum });
export const id = int(1, 2147483647);
export const day = Type.String({ format: 'date' });
export const minute = int(0, 1439);
export const money = int(1, 10_000_000);
export const idParam = { params: obj({ id: Type.String({ pattern: '^[1-9][0-9]{0,8}$' }) }) };
export const activeBody = obj({ active: Type.Boolean() });

export const health = obj({ flag: Type.Boolean(), conditions: Type.Array(Type.Enum(CONDITIONS), { maxItems: 10, uniqueItems: true }), note: text(500) });
export type Health = Static<typeof health>;
/** ไม่มีข้อควรระวัง = ไม่เก็บรายละเอียดค้างไว้ */
export const healthValue = (h: Health): Health => (h.flag ? { flag: true, conditions: h.conditions, note: h.note.trim() } : { flag: false, conditions: [], note: '' });
