/**
 * "Near me".
 *
 * A plain composite on `(lat, lng)` serves the bounding box the query uses before it
 * orders by true distance. Partial on open requests with coordinates, which is the only
 * set anyone searches near.
 */
export async function up(sql) {
  await sql(`
    CREATE INDEX IF NOT EXISTS print_requests_location_idx
      ON public.print_requests (lat, lng)
      WHERE deleted_at IS NULL AND status = 'open' AND lat IS NOT NULL AND lng IS NOT NULL
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.print_requests_location_idx');
}
