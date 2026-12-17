import {readFile} from 'node:fs/promises';
import type {PGlite} from '@electric-sql/pglite';

export type Interest = {
  kind: 'price-drop' | 'meterline-call';
  email: string;
  stack: {provider: string; model: string}[];
};


export async function prepareInterestDb(db: PGlite) {
  const sqlFile = new URL('../../db/results_interest.sql', import.meta.url);
  await db.exec(await readFile(sqlFile, 'utf8'));
  return db;
}

export async function writeResultInterest(db: PGlite, interest: Interest, ipKey: string) {
  const result = await db.query<{retry: number}>(
    'select public.record_results_interest($1, $2, $3::jsonb, $4) as retry',
    [interest.kind, interest.email, JSON.stringify(interest.stack), ipKey],
  );
  return result.rows[0].retry;
}
