/**
 * Opens a session for a device and issues its first refresh token.
 *
 * A use case of its own rather than a private helper, because register, login and
 * Google sign-in must all produce *identical* token sets. When that logic is copied
 * three times, the third copy is the one that forgets to set an expiry.
 */
export function makeIssueSession({ sessionRepository, tokenService, transaction }) {
  return async function issueSession({ user, deviceName, appVersion }, context = {}) {
    const expiresAt = tokenService.refreshTokenExpiry();

    return transaction.run(async () => {
      const session = await sessionRepository.createSession({
        userId: user.id,
        expiresAt,
        userAgent: context.userAgent ?? null,
        ip: context.ip ?? null,
        deviceName: deviceName ?? null,
        appVersion: appVersion ?? context.appVersion ?? null,
      });

      const refresh = tokenService.createOpaqueToken();
      await sessionRepository.createRefreshToken({
        sessionId: session.id,
        userId: user.id,
        tokenHash: refresh.hash,
        expiresAt,
      });

      return {
        accessToken: tokenService.signAccessToken({ userId: user.id, role: user.role, sessionId: session.id }),
        refreshToken: refresh.token,
        tokenType: 'Bearer',
        expiresInSeconds: tokenService.accessTokenLifetimeSeconds(),
        refreshExpiresAt: session.expires_at,
      };
    });
  };
}
