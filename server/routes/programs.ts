import type { App, Context } from '../context.ts';
import { KINDS } from '../lib/constants.ts';
import type { Tx } from '../lib/db.ts';
import { AppError, need } from '../lib/errors.ts';
import { activeBody, idParam, int, money, obj, text, Type, type Static } from '../lib/schema.ts';
import { log } from '../services/audit.ts';

const program = obj({ name: text(120, 1), kind: Type.Enum(KINDS), options: Type.Array(obj({ minutes: int(5, 600), price: money }), { minItems: 1, maxItems: 12 }) });
type Row = { id: string; name: string; kind: string; minutes: number; price: number; active: boolean };
const brief = (rows: Row[]) => ({ name: rows[0].name, kind: rows[0].kind, options: rows.map(({ minutes, price }) => ({ minutes, price })) });

/**
 * โปรแกรมหนึ่งตัว = แถวใน services ที่ชื่อเดียวกัน แถวละหนึ่งเวลา, id ของโปรแกรมคือ id ของแถวใดก็ได้ในนั้น
 * งานที่ลงไว้แล้วเก็บชื่อและราคาของตัวเอง การแก้ที่นี่จึงมีผลกับคิวที่ลงใหม่เท่านั้น
 */
export default function programRoutes(app: App, { db, owner }: Context) {
  const change = <T>(work: (tx: Tx) => Promise<T>) => db.$transaction(async (tx) => {
    await tx.$executeRaw`LOCK TABLE services IN SHARE ROW EXCLUSIVE MODE`; // แก้พร้อมกันสองเครื่อง ให้รอกัน
    return work(tx);
  });
  const rowsOf = async (tx: Tx, id: string): Promise<Row[]> => {
    const { name } = await tx.service.findUniqueOrThrow({ where: { id } });
    return tx.service.findMany({ where: { name }, orderBy: { minutes: 'asc' } });
  };
  const check = async (tx: Tx, b: Static<typeof program>, current?: string) => {
    const name = need(b.name, 'กรุณาใส่ชื่อโปรแกรม').replace(/\s+/g, ' ');
    if (new Set(b.options.map((o) => o.minutes)).size !== b.options.length) throw new AppError(400, 'มีเวลาซ้ำกัน');
    if (name !== current && (await tx.service.count({ where: { name } }))) throw new AppError(409, 'มีโปรแกรมชื่อนี้แล้ว');
    return { name, kind: b.kind, options: [...b.options].sort((x, y) => x.minutes - y.minutes) };
  };

  app.get('/api/programs', { preHandler: owner }, async () => {
    const groups = new Map<string, Row[]>();
    for (const s of await db.service.findMany({ orderBy: [{ sort: 'asc' }, { id: 'asc' }] })) groups.set(s.name, [...(groups.get(s.name) ?? []), s]);
    return { programs: [...groups.values()].map((rows) => { const sorted = rows.sort((a, b) => a.minutes - b.minutes); return { id: rows[0].id, active: rows[0].active, ...brief(sorted) }; }) };
  });

  app.post('/api/programs', { preHandler: owner, schema: { body: program } }, (req) => change(async (tx) => {
    const { name, kind, options } = await check(tx, req.body);
    const last = await tx.service.aggregate({ _max: { sort: true } });
    await tx.service.createMany({ data: options.map((o) => ({ ...o, name, kind, sort: (last._max.sort ?? 0) + 1 })) });
    await log(tx, req, 'program.create', { name, kind, options });
    return { ok: true };
  }));

  app.put('/api/programs/:id', { preHandler: owner, schema: { ...idParam, body: program } }, (req) => change(async (tx) => {
    const rows = await rowsOf(tx, req.params.id), from = brief(rows);
    const to = await check(tx, req.body, from.name);
    const { sort, active } = await tx.service.findFirstOrThrow({ where: { name: from.name }, orderBy: { sort: 'asc' } });
    await tx.service.deleteMany({ where: { name: from.name, minutes: { notIn: to.options.map((o) => o.minutes) } } });
    for (const o of to.options) {
      const data = { ...o, name: to.name, kind: to.kind }, old = rows.find((r) => r.minutes === o.minutes);
      if (old) await tx.service.update({ where: { id: old.id }, data });
      else await tx.service.create({ data: { ...data, sort, active } });
    }
    await log(tx, req, 'program.edit', { name: to.name, from, to });
    return { ok: true };
  }));

  app.put('/api/programs/:id/active', { preHandler: owner, schema: { ...idParam, body: activeBody } }, (req) => change(async (tx) => {
    const [{ name }] = await rowsOf(tx, req.params.id), { active } = req.body;
    if (!active && !(await tx.service.count({ where: { active: true, name: { not: name } } }))) throw new AppError(409, 'ต้องเปิดขายไว้อย่างน้อย 1 โปรแกรม');
    await tx.service.updateMany({ where: { name }, data: { active } });
    await log(tx, req, 'program.active', { name, active });
    return { ok: true };
  }));
}
