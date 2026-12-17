#!/usr/bin/env node
/**
 * `neon env pull`, then put the database name back.
 *
 * Neon writes the branch's *default* database into `DATABASE_URL`, which is `neondb`.
 * This project's schema lives in a database called `printforge`, so every pull would
 * otherwise point the app at an empty database — and the failure is quiet, because an
 * empty database answers connections perfectly well.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { logger } from '../src/infrastructure/logger/index.js';

const DATABASE = process.env.NEON_DATABASE_NAME || 'printforge';
const log = logger.child({ module: 'neon-env' });

execFileSync('neon', ['env', 'pull'], { stdio: 'inherit' });

const lines = readFileSync('.env', 'utf8').split('\n');
let repointed = 0;

const next = lines.map((line) => {
  const match = /^(DATABASE_URL|DATABASE_URL_UNPOOLED)=(.*)$/.exec(line);
  if (!match) return line;
  const replaced = match[2].replace(/\/neondb(\?|$)/, `/${DATABASE}$1`);
  if (replaced !== match[2]) repointed += 1;
  return `${match[1]}=${replaced}`;
});

writeFileSync('.env', next.join('\n'));
log.info({ database: DATABASE, repointed }, 'neon env pulled and database name pinned');
