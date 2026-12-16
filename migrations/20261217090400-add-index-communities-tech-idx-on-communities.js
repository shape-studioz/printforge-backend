/** Browsing the directory by technology — "resin rooms". */
export async function up(sql) {
  await sql(`
    CREATE INDEX IF NOT EXISTS communities_tech_idx
      ON public.communities (tech, member_count DESC)
      WHERE deleted_at IS NULL AND tech IS NOT NULL
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.communities_tech_idx');
}
