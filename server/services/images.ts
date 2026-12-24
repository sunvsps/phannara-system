// รูปทั้งหมดของระบบ: ไฟล์อยู่ใน R2 ฐานข้อมูลเก็บชื่อไฟล์
// เครื่องพัฒนาที่ไม่ได้ตั้งค่า R2 เก็บรูปในฐานข้อมูลแทน และย้ายขึ้น R2 เองเมื่อตั้งค่าแล้วเปิดเซิร์ฟเวอร์ใหม่
import { randomUUID } from 'node:crypto';
import type { Db } from '../lib/db.ts';
import { AppError } from '../lib/errors.ts';
import type { R2 } from '../lib/r2.ts';

type Bytes = Uint8Array<ArrayBuffer>;
type Place = { key: string; bytes: null } | { key: null; bytes: Bytes };
const newKey = (folder: string) => `${folder}/${randomUUID()}.jpg`;

export function createImages(r2: R2 | null) {
  // ลบไม่สำเร็จแค่เหลือไฟล์ที่ไม่มีใครใช้ ไม่ต้องให้งานของผู้ใช้ล้มเหลว
  const discard = async (key: string | null | undefined) => { if (r2 && key) await r2.remove(key).catch((e) => console.error('r2 remove', key, e)); };
  return {
    /** เก็บไฟล์ใหม่ก่อน แล้วให้ `save` บันทึกลงฐานข้อมูลและคืนชื่อไฟล์เดิม ไฟล์เดิมถูกลบหลังบันทึกสำเร็จเท่านั้น */
    async replace(folder: string, bytes: Bytes, save: (place: Place) => Promise<string | null | undefined>) {
      const place: Place = r2 ? { key: newKey(folder), bytes: null } : { key: null, bytes };
      if (r2 && place.key) await r2.put(place.key, bytes);
      let old: string | null | undefined;
      try { old = await save(place); } catch (e) { await discard(place.key); throw e; }
      await discard(old);
    },
    /** ลบถาวร คืนจำนวนรูปที่ลบไม่สำเร็จ */
    async removeAll(keys: string[]) {
      if (keys.length && !r2) return keys.length;
      const done = await Promise.allSettled(keys.map((key) => r2!.remove(key)));
      done.forEach((r, i) => { if (r.status === 'rejected') console.error('r2 remove', keys[i], r.reason); });
      return done.filter((r) => r.status === 'rejected').length;
    },
    async load(key: string | null | undefined, bytes: Uint8Array | null | undefined) {
      if (key && !r2) throw new Error('รูปนี้อยู่ใน R2 แต่ยังไม่ได้ตั้งค่า R2');
      const image = key ? await r2!.get(key) : bytes && Buffer.from(bytes);
      if (!image) throw new AppError(404, 'ไม่มีรูป');
      return image;
    },
  };
}
export type Images = ReturnType<typeof createImages>;

/** ย้ายรูปที่ยังค้างในฐานข้อมูลขึ้น R2 เรียกทุกครั้งที่เปิดเซิร์ฟเวอร์ได้ ไฟล์ขึ้นครบแล้วจึงล้างไบต์เดิม */
export async function moveImagesToR2(db: Db, r2: R2) {
  let moved = 0;
  const move = async (folder: string, bytes: Bytes, save: (key: string) => Promise<{ count: number }>) => {
    const key = newKey(folder);
    await r2.put(key, bytes);
    if ((await save(key)).count) moved += 1;
    else await r2.remove(key); // มีคนเปลี่ยนรูปไปก่อนแล้ว
  };
  for (const { id } of await db.therapist.findMany({ where: { photo: { not: null } }, select: { id: true } })) {
    const photo = (await db.therapist.findUnique({ where: { id }, select: { photo: true } }))?.photo;
    if (photo) await move(`therapists/${id}`, photo, (photo_key) => db.therapist.updateMany({ where: { id, photo }, data: { photo_key, photo: null } }));
  }
  for (const { job_id } of await db.jobForm.findMany({ where: { image: { not: null } }, select: { job_id: true } })) {
    const image = (await db.jobForm.findUnique({ where: { job_id }, select: { image: true } }))?.image;
    if (image) await move(`job-forms/${job_id}`, image, (image_key) => db.jobForm.updateMany({ where: { job_id, image }, data: { image_key, image: null } }));
  }
  return moved;
}
