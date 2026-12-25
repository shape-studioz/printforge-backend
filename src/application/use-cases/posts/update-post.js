/**
 * Edit a post.
 *
 * Only the author, and past a short quiet window the edit is stamped `editedAt` for
 * everyone to see. Silently rewriting a question after five people answered it turns
 * the whole thread into nonsense for whoever reads it next.
 */
import { NotFoundError, ForbiddenError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { postMapper } from '../../mappers/index.js';

export function makeUpdatePost({ postRepository, clock, listEntityMedia }) {
  return withDomainErrors(async function updatePost({ postId, user, fields }) {
    const row = await postRepository.findById(postId, user.id);
    if (!row) throw new NotFoundError('Post');

    const post = postMapper.toDomainPost(row);
    if (!post.canBeEditedBy(user)) throw new ForbiddenError('You can only edit your own post.', 'NOT_POST_AUTHOR');

    // Re-run the entity over the proposed result, so an edit cannot reach a state the
    // original post could never have been created in.
    postMapper.toDomainPost({ ...row, ...toRowShape(fields) });

    await postRepository.update(postId, { ...fields, markEdited: post.editIsVisible(clock.now()) });

    const updated = await postRepository.findById(postId, user.id);
    const media = await listEntityMedia({ entityType: 'post', entityId: postId });
    return postMapper.toApiPost(updated, { viewerId: user.id, media });
  });
}

/** The entity speaks domain; the row speaks snake_case. One place to translate. */
function toRowShape(fields) {
  const map = {
    title: 'title',
    body: 'body',
    printerId: 'printer_id',
    symptomId: 'symptom_id',
    materialId: 'material_id',
    printContext: 'print_context',
    tags: 'tags',
    tried: 'tried',
    visibility: 'visibility',
  };
  const row = {};
  for (const [key, column] of Object.entries(map)) {
    if (key in fields) row[column] = fields[key];
  }
  return row;
}
