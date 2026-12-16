/** Reports and moderator actions, as SQL. */
import { queryOne, queryMany } from '../pool.js';

const REPORT_SELECT = `
  r.id, r.reporter_id, r.target_type, r.target_id, r.target_owner_id, r.reason, r.details,
  r.status, r.resolution, r.resolution_note, r.handled_by, r.handled_at, r.created_at, r.updated_at,
  reporter.display_name AS reporter_display_name, reporter.username AS reporter_username,
  owner.display_name AS owner_display_name, owner.username AS owner_username,
  owner.status AS owner_status,
  handler.display_name AS handler_display_name
`;

const REPORT_JOINS = `
  FROM public.reports r
  LEFT JOIN public.users reporter ON reporter.id = r.reporter_id
  LEFT JOIN public.users owner ON owner.id = r.target_owner_id
  LEFT JOIN public.users handler ON handler.id = r.handled_by
`;

/** The tables a moderator may take content down in, keyed by the report's target type. */
const CONTENT_TABLES = Object.freeze({
  post: 'posts',
  answer: 'answers',
  comment: 'comments',
});

/** Where the owner of each kind of target is recorded. */
const OWNER_SOURCES = Object.freeze({
  post: { table: 'posts', column: 'author_id' },
  answer: { table: 'answers', column: 'author_id' },
  comment: { table: 'comments', column: 'author_id' },
  user: { table: 'users', column: 'id' },
  community: { table: 'communities', column: 'created_by' },
  print_request: { table: 'print_requests', column: 'requester_id' },
  message: { table: 'messages', column: 'sender_id' },
});

export function makeReportDb({ one = queryOne, many = queryMany } = {}) {
  return {
    async create(report) {
      return one(
        `INSERT INTO public.reports
           (reporter_id, target_type, target_id, target_owner_id, reason, details)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [
          report.reporterId,
          report.targetType,
          report.targetId,
          report.targetOwnerId,
          report.reason,
          report.details,
        ],
      );
    },

    async findById(id) {
      return one(`SELECT ${REPORT_SELECT} ${REPORT_JOINS} WHERE r.id = $1`, [id]);
    },

    async findOpenByReporter({ reporterId, targetType, targetId }) {
      return one(
        `SELECT id, status FROM public.reports
          WHERE reporter_id = $1 AND target_type = $2 AND target_id = $3
            AND status IN ('open', 'reviewing')`,
        [reporterId, targetType, targetId],
      );
    },

    /**
     * The queue.
     *
     * Urgent reasons come first regardless of age, then oldest first: a complaint that
     * has waited two days should not sit behind one filed a minute ago, and a self-harm
     * report should not sit behind either.
     */
    async listForModerator({ status = null, targetType = null, reason = null, limit, cursor = null }) {
      const values = [];
      const where = [];

      if (status) {
        values.push(status);
        where.push(`r.status = $${values.length}`);
      } else {
        where.push(`r.status IN ('open', 'reviewing')`);
      }
      if (targetType) {
        values.push(targetType);
        where.push(`r.target_type = $${values.length}`);
      }
      if (reason) {
        values.push(reason);
        where.push(`r.reason = $${values.length}`);
      }
      if (cursor) {
        // Urgent first, then oldest first: the two sorts run in opposite directions, so
        // the keyset is spelled out rather than written as a row comparison.
        values.push(cursor.urgent, cursor.createdAt, cursor.id);
        const n = values.length;
        where.push(
          `(
             (r.reason IN ('self_harm', 'violence', 'harassment', 'hate')) < $${n - 2}::BOOLEAN
             OR (
               (r.reason IN ('self_harm', 'violence', 'harassment', 'hate')) = $${n - 2}::BOOLEAN
               AND (r.created_at, r.id) > ($${n - 1}::TIMESTAMPTZ, $${n}::UUID)
             )
           )`,
        );
      }

      values.push(limit + 1);
      return many(
        `SELECT ${REPORT_SELECT},
                (r.reason IN ('self_harm', 'violence', 'harassment', 'hate')) AS urgent,
                (SELECT COUNT(*)::BIGINT FROM public.reports peer
                  WHERE peer.target_type = r.target_type AND peer.target_id = r.target_id) AS target_report_count
         ${REPORT_JOINS}
          WHERE ${where.join(' AND ')}
          ORDER BY urgent DESC, r.created_at ASC, r.id ASC
          LIMIT $${values.length}`,
        values,
      );
    },

    async listByReporter({ reporterId, limit, cursor = null }) {
      const values = [reporterId];
      const where = ['r.reporter_id = $1'];

      if (cursor) {
        values.push(cursor.createdAt, cursor.id);
        where.push(`(r.created_at, r.id) < ($${values.length - 1}::TIMESTAMPTZ, $${values.length}::UUID)`);
      }

      values.push(limit + 1);
      return many(
        `SELECT ${REPORT_SELECT} ${REPORT_JOINS}
          WHERE ${where.join(' AND ')}
          ORDER BY r.created_at DESC, r.id DESC
          LIMIT $${values.length}`,
        values,
      );
    },

    async countByTarget({ targetType, targetId }) {
      const row = await one(
        `SELECT COUNT(*)::BIGINT AS total,
                COUNT(*) FILTER (WHERE status IN ('open', 'reviewing'))::BIGINT AS open
           FROM public.reports
          WHERE target_type = $1 AND target_id = $2`,
        [targetType, targetId],
      );
      return { total: Number(row?.total ?? 0), open: Number(row?.open ?? 0) };
    },

    /** Closing is conditional on the report still being open, so two moderators cannot both close it. */
    async resolve({ reportId, status, resolution, note, handledBy }) {
      return one(
        `UPDATE public.reports
            SET status = $2, resolution = $3, resolution_note = $4,
                handled_by = $5, handled_at = now(), updated_at = now()
          WHERE id = $1 AND status IN ('open', 'reviewing')
          RETURNING id`,
        [reportId, status, resolution, note, handledBy],
      );
    },

    async claim({ reportId, moderatorId }) {
      return one(
        `UPDATE public.reports
            SET status = 'reviewing', handled_by = $2, updated_at = now()
          WHERE id = $1 AND status = 'open'
          RETURNING id`,
        [reportId, moderatorId],
      );
    },

    /**
     * Who made the thing being reported.
     *
     * Looked up server-side rather than taken from the client, because the owner decides
     * whether the report is a self-report and whose account a suspension would hit.
     */
    async findTargetOwner({ targetType, targetId }) {
      const source = OWNER_SOURCES[targetType];
      if (!source) return null;
      const row = await one(
        `SELECT ${source.column} AS owner_id FROM public.${source.table} WHERE id = $1`,
        [targetId],
      );
      return row ? row.owner_id : null;
    },

    async removeContent({ targetType, targetId, moderatorId, reason }) {
      const table = CONTENT_TABLES[targetType];
      if (!table) return null;
      return one(
        `UPDATE public.${table}
            SET deleted_at = now(), removed_by = $2, removed_reason = $3, updated_at = now()
          WHERE id = $1 AND deleted_at IS NULL
          RETURNING id`,
        [targetId, moderatorId, reason],
      );
    },

    /** Only a moderator's removal can be undone here — an author's own delete is theirs. */
    async restoreContent({ targetType, targetId }) {
      const table = CONTENT_TABLES[targetType];
      if (!table) return null;
      return one(
        `UPDATE public.${table}
            SET deleted_at = NULL, removed_by = NULL, removed_reason = NULL, updated_at = now()
          WHERE id = $1 AND removed_by IS NOT NULL
          RETURNING id`,
        [targetId],
      );
    },
  };
}

export const reportDb = makeReportDb();
