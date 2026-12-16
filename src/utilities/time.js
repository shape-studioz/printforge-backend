/**
 * Duration arithmetic. Pure: no clock is read here, a date is always passed in.
 */

/** "30d" / "15m" / "900" → milliseconds. */
export function ttlToMs(ttl) {
  if (typeof ttl === 'number') return ttl * 1000;
  const match = /^(\d+)\s*([smhdw])?$/.exec(String(ttl).trim());
  if (!match) throw new Error(`Unrecognised TTL "${ttl}"`);
  const value = Number(match[1]);
  const unit = match[2] ?? 's';
  const factor = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000, w: 604_800_000 }[unit];
  return value * factor;
}

export function ttlToSeconds(ttl) {
  return Math.floor(ttlToMs(ttl) / 1000);
}

export function expiryFrom(ttl, from = new Date()) {
  return new Date(from.getTime() + ttlToMs(ttl));
}

export function isPast(date, now = new Date()) {
  return new Date(date).getTime() <= now.getTime();
}
