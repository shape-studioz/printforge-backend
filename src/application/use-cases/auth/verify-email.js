/** Confirm an email address with the single-use code that was mailed. */
import { BadRequestError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { AuditAction } from '../../common/audit/audit-action.js';
import { AuthTokenType } from '../../../domain/entities/auth-token.entity.js';
import { isPast } from '../../../utilities/time.js';
import { userMapper } from '../../mappers/index.js';

export function makeVerifyEmail({ userRepository, sessionRepository, auditRepository, tokenService, transaction, clock }) {
  return withDomainErrors(async function verifyEmail({ token }, context = {}) {
    const record = await sessionRepository.findAuthToken({
      type: AuthTokenType.EMAIL_VERIFY,
      tokenHash: tokenService.hashToken(token),
    });

    if (!record) throw new BadRequestError('That verification link is not valid.', 'VERIFY_TOKEN_INVALID');
    if (record.consumed_at) throw new BadRequestError('That address is already verified.', 'VERIFY_TOKEN_USED');
    if (isPast(record.expires_at, clock.now())) {
      throw new BadRequestError('That verification link has expired.', 'VERIFY_TOKEN_EXPIRED');
    }

    const user = await transaction.run(async () => {
      const consumed = await sessionRepository.consumeAuthToken(record.id);
      if (!consumed) throw new BadRequestError('That address is already verified.', 'VERIFY_TOKEN_USED');
      return userRepository.markEmailVerified(record.user_id);
    });

    await auditRepository.record({
      action: AuditAction.EMAIL_VERIFIED,
      actorId: user.id,
      entityType: 'user',
      entityId: user.id,
      context,
    });

    return userMapper.toApiUser(user);
  });
}
