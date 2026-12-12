/**
 * Every uploaded file, tracked from before it exists.
 *
 * The upload is direct to Google Cloud Storage with a V4 signed PUT: the bytes never
 * pass through this API, which is what keeps a 100 MB video off the request path and
 * the server's memory. The row is written first, in `pending`, so the object has an
 * owner and a size limit before the client is given a URL — otherwise a signed URL is
 * an unattributable write into the bucket.
 *
 * `status` is the whole lifecycle:
 *   pending   — URL issued, bytes may or may not have arrived
 *   committed — the client reported success and the object was verified to exist
 *   deleted   — removed from the bucket
 *
 * `entity_type` / `entity_id` are filled when the asset is attached to something
 * (a post, a profile photo, a print request). Uncommitted or unattached assets older
 * than a day are swept, which is what stops an abandoned composer from leaking storage.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.media_assets (
      id            UUID NOT NULL DEFAULT gen_random_uuid(),
      owner_id      UUID NOT NULL,
      kind          TEXT NOT NULL,
      bucket        TEXT NOT NULL,
      object_path   TEXT NOT NULL,
      content_type  TEXT NOT NULL,
      size_bytes    BIGINT NOT NULL,
      actual_bytes  BIGINT,
      width         INTEGER,
      height        INTEGER,
      duration_ms   INTEGER,
      checksum      TEXT,
      status        TEXT NOT NULL DEFAULT 'pending',
      entity_type   TEXT,
      entity_id     UUID,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
      committed_at  TIMESTAMPTZ,
      deleted_at    TIMESTAMPTZ,
      CONSTRAINT media_assets_pkey PRIMARY KEY (id),
      CONSTRAINT media_assets_object_path_key UNIQUE (bucket, object_path),
      CONSTRAINT media_assets_owner_id_fkey FOREIGN KEY (owner_id)
        REFERENCES public.users (id) ON DELETE CASCADE,
      CONSTRAINT media_assets_kind_check CHECK (kind IN ('post', 'avatar', 'request', 'message', 'community')),
      CONSTRAINT media_assets_status_check CHECK (status IN ('pending', 'committed', 'deleted')),
      CONSTRAINT media_assets_size_check CHECK (size_bytes > 0)
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.media_assets');
}
