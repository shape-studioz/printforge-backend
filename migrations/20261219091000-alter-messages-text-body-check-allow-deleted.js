/**
 * A deleted message has no body.
 *
 * The original check said "a text message must have text", which is right while the
 * message exists and wrong the moment someone takes it back: deleting blanks the body
 * and the row became unwritable. Found by the test that deletes a message — the
 * constraint was doing its job against the one write that is allowed to break it.
 *
 * The rule now reads: a live text message must have text.
 */

export async function up(sql) {
  await sql('ALTER TABLE public.messages DROP CONSTRAINT IF EXISTS messages_text_body_check');
  await sql(`
    ALTER TABLE public.messages
      ADD CONSTRAINT messages_text_body_check CHECK (
        deleted_at IS NOT NULL OR kind <> 'text' OR char_length(body) >= 1
      )
  `);
}

export async function down(sql) {
  await sql('ALTER TABLE public.messages DROP CONSTRAINT IF EXISTS messages_text_body_check');
  await sql(`
    ALTER TABLE public.messages
      ADD CONSTRAINT messages_text_body_check CHECK (kind <> 'text' OR char_length(body) >= 1)
  `);
}
