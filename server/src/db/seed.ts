/**
 * Idempotent seed. Wipes and re-inserts the demo dataset on every run.
 * Designed for the demo environment; never runs against prod (guarded by env name).
 */
import bcrypt from 'bcryptjs';
import { pool, transaction } from './pool';
import { log } from '../logger';

const USERS = [
  { email: 'admin@helix.test',   full_name: 'Alex Carmichael',  role: 'admin',   password: 'admin' },
  { email: 'manager@helix.test', full_name: 'Priya Bhatt',      role: 'manager', password: 'manager' },
  { email: 'analyst@helix.test', full_name: 'Yusuf Ngata',      role: 'analyst', password: 'analyst' },
  { email: 'viewer@helix.test',  full_name: 'Roisin Connolly',  role: 'viewer',  password: 'viewer' },
  { email: 'manager2@helix.test',full_name: 'Daniel Okafor',    role: 'manager', password: 'manager2' },
];

const CLIENTS = [
  { name: 'Northwind Holdings',     contact_name: 'Marie Velasquez', contact_email: 'marie@northwindholdings.test' },
  { name: 'Brindle & Sons Ltd.',    contact_name: 'Tom Brindle',     contact_email: 't.brindle@brindleandsons.test' },
  { name: 'Aurora Biotech',         contact_name: 'Dr. Helena Park', contact_email: 'h.park@aurorabio.test' },
  { name: 'Mercer Logistics',       contact_name: 'Sam Mercer',      contact_email: 'sam@mercerlog.test' },
  { name: 'Ironbridge Capital',     contact_name: 'Olivia Reade',    contact_email: 'o.reade@ironbridgecap.test' },
];

// Engagement titles intentionally mundane. That's what real engagements
// look like.
const ENGAGEMENT_TEMPLATES = [
  { title: 'Q1 Compliance Review',         budget: 120, status: 'closed' },
  { title: 'ERP Discovery',                budget: 180, status: 'active' },
  { title: 'Risk Register Refresh',        budget: 60,  status: 'active' },
  { title: 'Vendor Consolidation Study',   budget: 90,  status: 'on_hold' },
  { title: 'Internal Controls Audit',      budget: 140, status: 'active' },
  { title: 'Process Mapping - Operations',   budget: 75,  status: 'closed' },
];

const TIME_DESCRIPTIONS = [
  'Stakeholder interviews',
  'Document review',
  'Workshop facilitation',
  'Findings write-up',
  'Internal review',
  'Client presentation prep',
  'Follow-up calls',
  'Data extraction and analysis',
];

function daysAgo(n: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

async function seed(): Promise<void> {
  // This script TRUNCATEs every domain table. We had a near-miss against
  // staging once when NODE_ENV wasn't set in a CI runner, so the guard is now
  // an explicit allow-list rather than just blocking 'production'.
  const env = process.env.NODE_ENV ?? '';
  const allowed = ['development', 'test'];
  if (!allowed.includes(env) && process.env.ALLOW_DESTRUCTIVE_SEED !== '1') {
    throw new Error(
      `Refusing to seed: NODE_ENV is ${JSON.stringify(env)}. ` +
      'Set NODE_ENV=development or ALLOW_DESTRUCTIVE_SEED=1 to confirm.',
    );
  }

  await transaction(async client => {
    log.info('clearing existing data');
    await client.query('TRUNCATE audit_log, time_entries, engagements, clients, users RESTART IDENTITY CASCADE');

    log.info('inserting users');
    const userIds: number[] = [];
    for (const u of USERS) {
      const hash = await bcrypt.hash(u.password, 10);
      const result = await client.query<{ id: number }>(
        `INSERT INTO users (email, full_name, password_hash, role)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [u.email, u.full_name, hash, u.role],
      );
      userIds.push(result.rows[0]!.id);
    }

    log.info('inserting clients');
    const clientIds: number[] = [];
    for (const c of CLIENTS) {
      const result = await client.query<{ id: number }>(
        `INSERT INTO clients (name, contact_name, contact_email, notes)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [c.name, c.contact_name, c.contact_email, null],
      );
      clientIds.push(result.rows[0]!.id);
    }

    log.info('inserting engagements');
    const managerIds = [userIds[1]!, userIds[4]!]; // Priya, Daniel
    const engagementIds: number[] = [];
    let engagementNum = 0;

    for (const cid of clientIds) {
      // Each client gets 2 engagements; deterministic so the demo looks identical run-to-run.
      for (let i = 0; i < 2; i++) {
        const tpl = ENGAGEMENT_TEMPLATES[engagementNum % ENGAGEMENT_TEMPLATES.length]!;
        const startsOn = daysAgo(120 - engagementNum * 7);
        const endsOn = tpl.status === 'closed' ? daysAgo(30 + engagementNum * 3) : null;
        const result = await client.query<{ id: number }>(
          `INSERT INTO engagements (client_id, manager_id, title, status, starts_on, ends_on, budget_hours)
           VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
          [
            cid,
            managerIds[engagementNum % managerIds.length]!,
            tpl.title,
            tpl.status,
            startsOn,
            endsOn,
            tpl.budget,
          ],
        );
        engagementIds.push(result.rows[0]!.id);
        engagementNum++;
      }
    }

    log.info('inserting time entries');
  // ~6 entries per engagement, spread over the last few months.
  // Two users post time: Yusuf (analyst) and Priya (manager).
    const timeUsers = [userIds[2]!, userIds[1]!];
    let entryCount = 0;
    for (const eid of engagementIds) {
      for (let i = 0; i < 6; i++) {
        const user = timeUsers[i % timeUsers.length]!;
        const daysBack = (entryCount * 3 + i * 2) % 110;
        const hours = (1 + ((entryCount + i) % 6)) + 0.5;
        const desc = TIME_DESCRIPTIONS[(entryCount + i) % TIME_DESCRIPTIONS.length]!;
        await client.query(
          `INSERT INTO time_entries (engagement_id, user_id, worked_on, hours, description, billable)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [eid, user, daysAgo(daysBack), hours.toFixed(2), desc, (entryCount + i) % 5 !== 0],
        );
        entryCount++;
      }
    }

    log.info('seed complete', {
      users: USERS.length,
      clients: CLIENTS.length,
      engagements: engagementIds.length,
      time_entries: entryCount,
    });
  });
}

seed()
  .then(() => pool.end())
  .catch(err => {
    log.error('seed failed', { err: (err as Error).message });
    void pool.end();
    process.exit(1);
  });
