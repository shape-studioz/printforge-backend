#!/usr/bin/env node
/**
 * CLI for migrations.
 *
 *   npm run migrate                 apply everything pending
 *   npm run migrate:status          what is applied, what is pending, what drifted
 *   npm run migrate:down            roll back the last one   (-- --count=3 for more)
 *   npm run migrate:create -- create-table-posts
 */
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { up, down, status, nextMigrationTimestamp, MIGRATIONS_DIR } from '../src/adapters/service-providers/postgres/migrator.js';
import { closePool } from '../src/adapters/service-providers/postgres/pool.js';
import { logger } from '../src/infrastructure/logger/index.js';

const [, , command = 'up', ...rest] = process.argv;

const flags = Object.fromEntries(
  rest.filter((a) => a.startsWith('--')).map((a) => {
    const [k, v = 'true'] = a.replace(/^--/, '').split('=');
    return [k, v];
  }),
);
const positional = rest.filter((a) => !a.startsWith('--'));

const TEMPLATE = (name) => `/**
 * ${name}
 *
 * Conventions:
 *   - raw SQL, CREATE TABLE IF NOT EXISTS, \`down\` undoes exactly what \`up\` did
 *   - indexes go in their own migration file, named <table>_<cols>_idx
 *   - id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY
 *   - created_at / updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
 */

export async function up(sql) {
  await sql(\`
    CREATE TABLE IF NOT EXISTS public.example (
      id         UUID NOT NULL DEFAULT gen_random_uuid(),
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT example_pkey PRIMARY KEY (id)
    )
  \`);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.example');
}
`;

async function main() {
  switch (command) {
    case 'up': {
      const applied = await up({ to: flags.to ?? null });
      logger.info({ count: applied.length, applied }, 'migrate up finished');
      break;
    }
    case 'down': {
      const count = Number.parseInt(flags.count ?? '1', 10);
      const reverted = await down({ count });
      logger.info({ count: reverted.length, reverted }, 'migrate down finished');
      break;
    }
    case 'status': {
      const { migrations, orphans } = await status();
      const pending = migrations.filter((m) => !m.applied);
      const drifted = migrations.filter((m) => m.changedSinceApplied);
      for (const m of migrations) {
        const mark = m.applied ? (m.changedSinceApplied ? 'DRIFT ' : 'applied') : 'pending';
        process.stdout.write(`${mark}  ${m.file}\n`);
      }
      process.stdout.write(`\n${migrations.length} total, ${pending.length} pending\n`);
      if (drifted.length) process.stdout.write(`${drifted.length} applied migration(s) edited on disk\n`);
      if (orphans.length) process.stdout.write(`${orphans.length} applied migration(s) missing from disk: ${orphans.join(', ')}\n`);
      break;
    }
    case 'create': {
      const name = positional.join('-').trim();
      if (!name || !/^[a-z0-9-]+$/.test(name)) {
        throw new Error('Usage: npm run migrate:create -- create-table-posts  (lowercase, hyphens only)');
      }
      const file = `${nextMigrationTimestamp()}-${name}.js`;
      await mkdir(MIGRATIONS_DIR, { recursive: true });
      const full = path.join(MIGRATIONS_DIR, file);
      await writeFile(full, TEMPLATE(name), { flag: 'wx' });
      process.stdout.write(`created migrations/${file}\n`);
      break;
    }
    default:
      throw new Error(`Unknown command "${command}". Use up | down | status | create.`);
  }
}

main()
  .then(() => closePool())
  .then(() => process.exit(0))
  .catch(async (err) => {
    logger.error({ err: { message: err.message, stack: err.stack } }, 'migration command failed');
    await closePool().catch(() => {});
    process.exit(1);
  });
