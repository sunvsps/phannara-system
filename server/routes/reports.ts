import type { App, Context } from '../context.ts';
import { date } from '../lib/dates.ts';
import { AppError } from '../lib/errors.ts';
import { day, obj, Type } from '../lib/schema.ts';
import { workbook } from '../lib/xlsx.ts';
import { log } from '../services/audit.ts';
import { REPORT_KEYS, runReport } from '../services/reports.ts';

const thai = (d: string) => date(d).toLocaleDateString('th-TH-u-ca-gregory', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const range = obj({ from: day, to: day });
const ordered = ({ from, to }: { from: string; to: string }) => { if (from > to) throw new AppError(400, 'วันเริ่มต้องไม่เกินวันสุดท้าย'); };

export default function reportRoutes(app: App, { db, owner }: Context) {
  app.get('/api/reports/:key', { preHandler: owner, schema: { params: obj({ key: Type.Enum(REPORT_KEYS) }), querystring: range } }, async (req) => {
    ordered(req.query);
    return runReport(db, req.params.key, req.query.from, req.query.to);
  });

  app.get('/api/export/:key', { preHandler: owner, schema: { params: obj({ key: Type.Enum([...REPORT_KEYS, 'all' as const]) }), querystring: range } }, async (req, reply) => {
    ordered(req.query);
    const { from, to } = req.query, { key } = req.params;
    const list = await Promise.all((key === 'all' ? REPORT_KEYS : [key]).map((k) => runReport(db, k, from, to)));
    const sub = `Phannara Massage • ${from === to ? thai(from) : `${thai(from)} – ${thai(to)}`} • หน่วยเป็นบาท`;
    const file = workbook(list.map((r) => ({ name: r.title, title: r.title, sub, cols: r.cols, rows: r.rows })));
    await log(db, req, 'report.export', { key, from, to });
    const name = `${key === 'all' ? 'รายงานทั้งหมด' : list[0].title} ${from}${from === to ? '' : ` ถึง ${to}`}.xlsx`.replaceAll('/', '-');
    return reply.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      .header('Content-Disposition', `attachment; filename="phannara-${key}-${from}.xlsx"; filename*=UTF-8''${encodeURIComponent(name)}`).send(file);
  });
}
