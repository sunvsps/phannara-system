import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { hashPassword } from './auth.js';

pg.types.setTypeParser(1082, (v) => v); // keep dates as 'YYYY-MM-DD'

export const createPool = (url) => new pg.Pool({ connectionString: url, max: 10 });

export async function tx(pool, fn) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const out = await fn(c);
    await c.query('COMMIT');
    return out;
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

const THERAPISTS = [["P'Som", 'พี่ส้ม', 'F'], ["P'Aor", 'พี่อ้อ', 'F'], ["P'May", 'พี่เมย์', 'F'], ["P'In", 'พี่อิน', 'M']];
const BEDS = [['เตียงไทย', 'thai', 6], ['เตียง Oil', 'oil', 4], ['เก้าอี้เท้า', 'foot', 5], ['ฟูกเสริม', 'spare', 1]];
// Prices from the public booking page in branch winner.
const SERVICES = [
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

const MIGRATIONS = ['001_init', '002_people_courses', '003_arrival'];

export async function setup(pool, env = {}) {
  await tx(pool, async (c) => {
    await c.query('SELECT pg_advisory_xact_lock(1931)');
    await c.query('CREATE TABLE IF NOT EXISTS migrations (name text PRIMARY KEY, at timestamptz NOT NULL DEFAULT now())');
    const done = new Set((await c.query('SELECT name FROM migrations')).rows.map((r) => r.name));
    const fresh = MIGRATIONS.filter((m) => !done.has(m));
    for (const m of fresh) {
      await c.query(await readFile(new URL(`../db/${m}.sql`, import.meta.url), 'utf8'));
      await c.query('INSERT INTO migrations(name) VALUES ($1)', [m]);
    }
    const empty = async (t) => !(await c.query(`SELECT 1 FROM ${t} LIMIT 1`)).rowCount;
    if (await empty('therapists'))
      for (const [i, t] of THERAPISTS.entries()) await c.query('INSERT INTO therapists(name,nick,gender,sort) VALUES($1,$2,$3,$4)', [...t, i]);
    if (await empty('beds')) {
      let n = 0;
      for (const [name, kind, count] of BEDS)
        for (let i = 1; i <= count; i++) await c.query('INSERT INTO beds(name,kind,sort) VALUES($1,$2,$3)', [`${name} ${i}`, kind, n++]);
    }
    if (await empty('services')) {
      let n = 0;
      for (const [name, kind, prices] of SERVICES)
        for (const [m, p] of Object.entries(prices)) await c.query('INSERT INTO services(name,kind,minutes,price,sort) VALUES($1,$2,$3,$4,$5)', [name, kind, m, p, n++]);
    }
    if (fresh.includes('002_people_courses')) {
      const seed = new URL('../db/seed/', import.meta.url);
      for (const p of JSON.parse(await readFile(new URL('therapists.json', seed), 'utf8')))
        await c.query(`UPDATE therapists SET age = $2, years = $3, languages = $4, specialty = $5, bio = $6, cert = $7, photo = $8 WHERE name = $1`,
          [p.name, p.age, p.years, p.languages, p.specialty, p.bio, p.cert, await readFile(new URL(p.file, seed))]);
    }
    if (await empty('users'))
      for (const [role, pw] of [['owner', env.OWNER_PASSWORD], ['reception', env.RECEPTION_PASSWORD]])
        if (pw) await c.query('INSERT INTO users(username,role,pass_hash) VALUES($1,$1,$2)', [role, await hashPassword(pw)]);
  });
}
