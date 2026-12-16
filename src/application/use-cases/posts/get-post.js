/** One post, with its media and the viewer's state. */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { postMapper } from '../../mappers/index.js';

export function makeGetPost({ postRepository, listEntityMedia }) {
  return withDomainErrors(async function getPost({ postId, viewerId = null }) {
    const row = await postRepository.findById(postId, viewerId);
    if (!row) throw new NotFoundError('Post');
    const media = await listEntityMedia({ entityType: 'post', entityId: postId });
    return postMapper.toApiPost(row, { viewerId, media });
  });
}
