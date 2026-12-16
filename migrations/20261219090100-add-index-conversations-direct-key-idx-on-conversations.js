/** One direct conversation per pair, ever. */
export async function up(sql) {
  await sql(`
    CREATE UNIQUE INDEX IF NOT EXISTS conversations_direct_key_idx
      ON public.conversations (direct_key)
      WHERE direct_key IS NOT NULL
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.conversations_direct_key_idx');
}
