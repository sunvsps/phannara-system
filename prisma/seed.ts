// ข้อมูลตั้งต้นของร้าน ใส่เฉพาะตารางที่ยังว่าง เรียกทุกครั้งที่เปิดเซิร์ฟเวอร์ได้
import { readFile } from 'node:fs/promises';
import type { Db } from '../server/lib/db.ts';
import { hashPassword } from '../server/lib/password.ts';

const THERAPISTS = [["P'Som", 'พี่ส้ม', 'F'], ["P'Aor", 'พี่อ้อ', 'F'], ["P'May", 'พี่เมย์', 'F'], ["P'In", 'พี่อิน', 'M']];
const BEDS: [string, string, number][] = [['เตียงไทย', 'thai', 6], ['เตียง Oil', 'oil', 4], ['เก้าอี้เท้า', 'foot', 5], ['ฟูกเสริม', 'spare', 1]];
// ราคาจากหน้าจองสาธารณะใน branch winner
const SERVICES: [name: string, kind: string, prices: Record<number, number>][] = [
  ['Traditional Massage นวดแผนโบราณ', 'thai', { 60: 400, 90: 600, 120: 800 }],
  ['Thai Relaxing นวดผ่อนคลาย', 'thai', { 60: 350, 90: 500, 120: 700 }],
  ['Thai Strong นวดหนัก', 'thai', { 60: 400, 90: 600, 120: 800 }],
  ['Back, Neck & Shoulder หลัง คอ บ่า ไหล่', 'thai', { 30: 250, 60: 400, 90: 600, 120: 800 }],
  ['Deep Tissue ดีพทิชชู', 'thai', { 60: 600, 90: 900, 120: 1200 }],
  ['Herbal Compress ประคบสมุนไพร', 'thai', { 90: 750, 120: 900 }],
  ['Aroma Oil น้ำมันอโรมา', 'oil', { 60: 500, 90: 750, 120: 1000 }],
  ['Thai Oil นวดไทยน้ำมัน', 'oil', { 60: 500, 90: 750, 120: 1000 }],
  ['Foot Massage นวดเท้า', 'foot', { 30: 200, 60: 300, 90: 450, 120: 600 }],
  ['Body Scrub สครับผิวกาย', 'oil', { 60: 650 }],
  ['Foot Scrub สครับเท้า', 'foot', { 30: 350 }],
  ['Face Scrub สครับผิวหน้า', 'thai', { 30: 450 }],
  ['Face Massage นวดหน้า', 'thai', { 45: 500 }],
];
interface Profile { name: string; file: string; age: number; years: number; languages: string; specialty: string; bio: string; cert: string }

export async function seed(db: Db, env: Record<string, string | undefined> = {}) {
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(1931)`; // เปิดหลายเครื่องพร้อมกันไม่ใส่ซ้ำ
    if (!(await tx.therapist.count())) {
      const folder = new URL('./seed-data/', import.meta.url), profiles: Profile[] = JSON.parse(await readFile(new URL('therapists.json', folder), 'utf8'));
      for (const [sort, [name, nick, gender]] of THERAPISTS.entries()) {
        const p = profiles.find((x) => x.name === name);
        await tx.therapist.create({ data: { name, nick, gender, sort, ...(p && { age: p.age, years: p.years, languages: p.languages, specialty: p.specialty, bio: p.bio, cert: p.cert, photo: new Uint8Array(await readFile(new URL(p.file, folder))) }) } });
      }
    }
    if (!(await tx.bed.count())) await tx.bed.createMany({ data: BEDS.flatMap(([name, kind, count]) => Array.from({ length: count }, (_, i) => ({ name: `${name} ${i + 1}`, kind }))).map((b, sort) => ({ ...b, sort })) });
    if (!(await tx.service.count())) await tx.service.createMany({ data: SERVICES.flatMap(([name, kind, prices]) => Object.entries(prices).map(([minutes, price]) => ({ name, kind, minutes: Number(minutes), price }))).map((s, sort) => ({ ...s, sort })) });
    if (!(await tx.user.count()))
      for (const [role, password] of [['owner', env.OWNER_PASSWORD], ['reception', env.RECEPTION_PASSWORD]] as const)
        if (password) await tx.user.create({ data: { username: role, role, pass_hash: await hashPassword(password) } });
  });
}
