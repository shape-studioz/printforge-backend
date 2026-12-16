/**
 * Answer a question.
 *
 * The row, its media, the question's `answer_count` and the answerer's `answers` stat
 * all move in one transaction. A question showing "3 answers" with two visible is the
 * kind of inconsistency people screenshot.
 *
 * Only questions take answers. A showcase gets comments — that split is the product
 * working as intended, not a missing feature.
 */
import { NotFoundError, BadRequestError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { makeAnswer } from '../../../domain/entities/answer.entity.js';
import { assertPostIsActionable } from '../../../domain/entities/post.entity.js';
import { MAX_MEDIA_PER_POST } from '../../../domain/entities/media-asset.entity.js';
import { postMapper, answerMapper } from '../../mappers/index.js';
import { NotificationType } from '../../../domain/constants/notification.js';

export function makeCreateAnswer({
  answerRepository,
  postRepository,
  userRepository,
  transaction,
  attachMedia,
  listEntityMedia,
  notify,
}) {
  return withDomainErrors(async function createAnswer({ postId, authorId, body, mediaIds = [] }) {
    if (mediaIds.length > MAX_MEDIA_PER_POST) {
      throw new BadRequestError(`An answer carries at most ${MAX_MEDIA_PER_POST} files.`, 'TOO_MANY_MEDIA');
    }

    const postRow = await postRepository.findById(postId, authorId);
    if (!postRow) throw new NotFoundError('Post');

    const post = postMapper.toDomainPost(postRow);
    assertPostIsActionable(post);
    if (!post.isQuestion()) {
      throw new BadRequestError('Only a question can be answered. Comment instead.', 'POST_NOT_QUESTION');
    }

    const answer = makeAnswer({ postId, authorId, body });

    const created = await transaction.run(async () => {
      const row = await answerRepository.create({
        postId: answer.postId,
        authorId: answer.authorId,
        body: answer.body,
      });

      if (mediaIds.length) {
        await attachMedia({ ids: mediaIds, ownerId: authorId, entityType: 'answer', entityId: row.id });
      }

      await postRepository.adjustCounters(postId, { answers: 1 });
      await userRepository.bumpStats(authorId, { answers: 1 });

      return row;
    });

    const row = await answerRepository.findById(created.id, authorId);
    const media = mediaIds.length ? await listEntityMedia({ entityType: 'answer', entityId: created.id }) : [];

    // The one notification this product exists for: somebody answered you.
    await notify({
      userId: post.authorId,
      actorId: authorId,
      actorName: row.author_display_name,
      type: NotificationType.ANSWER_RECEIVED,
      entityType: 'post',
      entityId: post.id,
      subject: post.title,
      data: { postId: post.id, answerId: created.id },
    });

    return answerMapper.toApiAnswer(row, { viewerId: authorId, media });
  });
}
