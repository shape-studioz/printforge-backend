/** Print requests and their offers, as SQL. */
import { query, queryOne, queryMany } from '../pool.js';

const REQUEST_SELECT = `
  r.id, r.requester_id, r.title, r.notes, r.status, r.quantity, r.material_id,
  r.filament_brand, r.color_name, r.tech, r.weight_grams, r.est_time_hours, r.deadline,
  r.fulfillment, r.budget_min_cents, r.budget_max_cents, r.currency,
  r.city, r.country, r.lat, r.lng, r.offer_count, r.accepted_offer_id, r.accepted_maker_id,
  r.created_at, r.updated_at, r.completed_at, r.cancelled_at, r.deleted_at,
  u.display_name AS requester_display_name, u.username AS requester_username,
  u.photo_url AS requester_photo_url,
  m.name AS material_name
`;

const REQUEST_JOINS = `
  FROM public.print_requests r
  JOIN public.users u ON u.id = r.requester_id
  LEFT JOIN public.materials m ON m.id = r.material_id
`;

const OFFER_SELECT = `
  o.id, o.request_id, o.maker_id, o.price_cents, o.currency, o.eta_days, o.message,
  o.status, o.created_at, o.updated_at,
  u.display_name AS maker_display_name, u.username AS maker_username,
  u.photo_url AS maker_photo_url,
  COALESCE(s.prints, 0) AS maker_prints,
  COALESCE(s.followers, 0) AS maker_followers
`;

const OFFER_JOINS = `
  FROM public.print_request_offers o
  JOIN public.users u ON u.id = o.maker_id
  LEFT JOIN public.user_stats s ON s.user_id = o.maker_id
`;

/**
 * Great-circle distance, in kilometres, as a SQL expression.
 *
 * Spelled out rather than reached for in PostGIS: the only question asked is "how far
 * is this", and one `acos` over a bounding-boxed set is cheaper than a dependency.
 */
function distanceExpression(latParam, lngParam) {
  return `(6371 * acos(
    LEAST(1, GREATEST(-1,
      cos(radians($${latParam})) * cos(radians(r.lat)) *
      cos(radians(r.lng) - radians($${lngParam})) +
      sin(radians($${latParam})) * sin(radians(r.lat))
    ))
  ))`;
}

export function makePrintRequestDb({ one = queryOne, many = queryMany, run = query } = {}) {
  return {
    async create(request) {
      return one(
        `INSERT INTO public.print_requests
           (requester_id, title, notes, quantity, material_id, filament_brand, color_name, tech,
            weight_grams, est_time_hours, deadline, fulfillment, budget_min_cents, budget_max_cents,
            currency, city, country, lat, lng)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
         RETURNING id`,
        [
          request.requesterId,
          request.title,
          request.notes,
          request.quantity,
          request.materialId,
          request.filamentBrand,
          request.colorName,
          request.tech,
          request.weightGrams,
          request.estTimeHours,
          request.deadline,
          request.fulfillment,
          request.budgetMinCents,
          request.budgetMaxCents,
          request.currency,
          request.city,
          request.country,
          request.lat,
          request.lng,
        ],
      );
    },

    async findById(id) {
      return one(
        `SELECT ${REQUEST_SELECT} ${REQUEST_JOINS}
          WHERE r.id = $1 AND r.deleted_at IS NULL`,
        [id],
      );
    },

    async update(id, fields) {
      const columns = {
        title: 'title',
        notes: 'notes',
        quantity: 'quantity',
        materialId: 'material_id',
        filamentBrand: 'filament_brand',
        colorName: 'color_name',
        tech: 'tech',
        weightGrams: 'weight_grams',
        estTimeHours: 'est_time_hours',
        deadline: 'deadline',
        fulfillment: 'fulfillment',
        budgetMinCents: 'budget_min_cents',
        budgetMaxCents: 'budget_max_cents',
        currency: 'currency',
        city: 'city',
        country: 'country',
        lat: 'lat',
        lng: 'lng',
      };

      const values = [id];
      const sets = [];
      for (const [key, column] of Object.entries(columns)) {
        if (!(key in fields)) continue;
        values.push(fields[key]);
        sets.push(`${column} = $${values.length}`);
      }
      if (!sets.length) return null;
      sets.push('updated_at = now()');

      return one(
        `UPDATE public.print_requests SET ${sets.join(', ')}
          WHERE id = $1 AND deleted_at IS NULL
          RETURNING id`,
        values,
      );
    },

    async softDelete(id) {
      return one(
        `UPDATE public.print_requests SET deleted_at = now(), updated_at = now()
          WHERE id = $1 AND deleted_at IS NULL
          RETURNING id`,
        [id],
      );
    },

    /**
     * The board.
     *
     * `nearest` needs a position and narrows to a bounding box first — the index can
     * use that, and the trigonometry then runs over a handful of rows rather than the
     * table.
     */
    async list({
      status = null,
      materialId = null,
      tech = null,
      fulfillment = null,
      city = null,
      q = null,
      lat = null,
      lng = null,
      radiusKm = null,
      sort = 'recent',
      limit = 21,
      cursor = null,
    }) {
      const values = [];
      const where = ['r.deleted_at IS NULL'];

      if (status) {
        values.push(status);
        where.push(`r.status = $${values.length}`);
      }
      if (materialId) {
        values.push(materialId);
        where.push(`r.material_id = $${values.length}`);
      }
      if (tech) {
        values.push(tech);
        where.push(`r.tech = $${values.length}`);
      }
      if (fulfillment) {
        values.push(fulfillment);
        where.push(`(r.fulfillment = $${values.length} OR r.fulfillment = 'either')`);
      }
      if (city) {
        values.push(city);
        where.push(`r.city ILIKE $${values.length}`);
      }
      if (q) {
        values.push(q);
        where.push(`r.search_tsv @@ websearch_to_tsquery('english', $${values.length})`);
      }

      let distance = null;
      if (lat !== null && lng !== null) {
        values.push(lat, lng);
        const latParam = values.length - 1;
        const lngParam = values.length;
        distance = distanceExpression(latParam, lngParam);

        where.push('r.lat IS NOT NULL AND r.lng IS NOT NULL');
        if (radiusKm) {
          // The box is a cheap pre-filter the index can serve; the exact circle is cut
          // by the HAVING-free `AND` on the distance below.
          values.push(radiusKm);
          const radiusParam = values.length;
          where.push(`r.lat BETWEEN $${latParam} - ($${radiusParam} / 111.0) AND $${latParam} + ($${radiusParam} / 111.0)`);
          where.push(
            `r.lng BETWEEN $${lngParam} - ($${radiusParam} / (111.0 * GREATEST(0.01, cos(radians($${latParam}))))) ` +
              `AND $${lngParam} + ($${radiusParam} / (111.0 * GREATEST(0.01, cos(radians($${latParam})))))`,
          );
          where.push(`${distance} <= $${radiusParam}`);
        }
      }

      const orders = {
        recent: 'r.created_at DESC, r.id DESC',
        deadline: 'r.deadline ASC NULLS LAST, r.created_at DESC, r.id DESC',
        budget: 'r.budget_max_cents DESC NULLS LAST, r.created_at DESC, r.id DESC',
        nearest: distance ? `${distance} ASC, r.id ASC` : 'r.created_at DESC, r.id DESC',
      };

      // Keyset only where the sort key is stable and comparable; the distance and
      // budget orders page on `(created_at, id)` beneath their own ordering, which is
      // honest about what it can guarantee.
      if (cursor) {
        values.push(cursor.createdAt, cursor.id);
        const n = values.length;
        where.push(`(r.created_at, r.id) < ($${n - 1}::TIMESTAMPTZ, $${n}::UUID)`);
      }
      values.push(limit);

      return many(
        `SELECT ${REQUEST_SELECT}${distance ? `, ${distance} AS distance_km` : ''}
         ${REQUEST_JOINS}
          WHERE ${where.join(' AND ')}
          ORDER BY ${orders[sort] ?? orders.recent}
          LIMIT $${values.length}`,
        values,
      );
    },

    async listForRequester({ requesterId, status = null, limit = 21, cursor = null }) {
      const values = [requesterId];
      const where = ['r.requester_id = $1', 'r.deleted_at IS NULL'];
      if (status) {
        values.push(status);
        where.push(`r.status = $${values.length}`);
      }
      if (cursor) {
        values.push(cursor.createdAt, cursor.id);
        const n = values.length;
        where.push(`(r.created_at, r.id) < ($${n - 1}::TIMESTAMPTZ, $${n}::UUID)`);
      }
      values.push(limit);

      return many(
        `SELECT ${REQUEST_SELECT} ${REQUEST_JOINS}
          WHERE ${where.join(' AND ')}
          ORDER BY r.created_at DESC, r.id DESC
          LIMIT $${values.length}`,
        values,
      );
    },

    /** Jobs a maker won: the request, seen from the other side. */
    async listForMaker({ makerId, limit = 21, cursor = null }) {
      const values = [makerId];
      const where = ['r.accepted_maker_id = $1', 'r.deleted_at IS NULL'];
      if (cursor) {
        values.push(cursor.createdAt, cursor.id);
        const n = values.length;
        where.push(`(r.created_at, r.id) < ($${n - 1}::TIMESTAMPTZ, $${n}::UUID)`);
      }
      values.push(limit);

      return many(
        `SELECT ${REQUEST_SELECT} ${REQUEST_JOINS}
          WHERE ${where.join(' AND ')}
          ORDER BY r.created_at DESC, r.id DESC
          LIMIT $${values.length}`,
        values,
      );
    },

    /** The timestamps are set here so a status and its stamp can never disagree. */
    async setStatus(id, status) {
      return one(
        `UPDATE public.print_requests
            SET status = $2,
                completed_at = CASE WHEN $2 = 'completed' THEN now() ELSE completed_at END,
                cancelled_at = CASE WHEN $2 = 'cancelled' THEN now() ELSE cancelled_at END,
                updated_at = now()
          WHERE id = $1 AND deleted_at IS NULL
          RETURNING id, status, accepted_offer_id, accepted_maker_id`,
        [id, status],
      );
    },

    async setAcceptedOffer({ requestId, offerId, makerId, status = 'accepted' }) {
      return one(
        `UPDATE public.print_requests
            SET accepted_offer_id = $2, accepted_maker_id = $3, status = $4, updated_at = now()
          WHERE id = $1 AND deleted_at IS NULL
          RETURNING id, status, accepted_offer_id, accepted_maker_id`,
        [requestId, offerId, makerId, status],
      );
    },

    async createOffer(offer) {
      return one(
        `INSERT INTO public.print_request_offers
           (request_id, maker_id, price_cents, currency, eta_days, message)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [offer.requestId, offer.makerId, offer.priceCents, offer.currency, offer.etaDays, offer.message],
      );
    },

    async findOfferById(id) {
      return one(`SELECT ${OFFER_SELECT} ${OFFER_JOINS} WHERE o.id = $1`, [id]);
    },

    async findOfferByMaker({ requestId, makerId }) {
      return one(
        `SELECT ${OFFER_SELECT} ${OFFER_JOINS}
          WHERE o.request_id = $1 AND o.maker_id = $2
            AND o.status IN ('pending', 'accepted')`,
        [requestId, makerId],
      );
    },

    /** Cheapest first: the requester is comparing prices, not reading a timeline. */
    async listOffers({ requestId, limit = 51, cursor = null }) {
      const values = [requestId];
      const where = ['o.request_id = $1'];
      if (cursor) {
        values.push(cursor.priceCents, cursor.id);
        const n = values.length;
        where.push(`(o.price_cents, o.id) > ($${n - 1}::INTEGER, $${n}::UUID)`);
      }
      values.push(limit);

      return many(
        `SELECT ${OFFER_SELECT} ${OFFER_JOINS}
          WHERE ${where.join(' AND ')}
          ORDER BY o.price_cents ASC, o.id ASC
          LIMIT $${values.length}`,
        values,
      );
    },

    async listOffersByMaker({ makerId, limit = 21, cursor = null }) {
      const values = [makerId];
      const where = ['o.maker_id = $1', 'r.deleted_at IS NULL'];
      if (cursor) {
        values.push(cursor.createdAt, cursor.id);
        const n = values.length;
        where.push(`(o.created_at, o.id) < ($${n - 1}::TIMESTAMPTZ, $${n}::UUID)`);
      }
      values.push(limit);

      return many(
        `SELECT ${OFFER_SELECT}, r.title AS request_title, r.status AS request_status
         ${OFFER_JOINS}
         JOIN public.print_requests r ON r.id = o.request_id
          WHERE ${where.join(' AND ')}
          ORDER BY o.created_at DESC, o.id DESC
          LIMIT $${values.length}`,
        values,
      );
    },

    async setOfferStatus({ offerId, status }) {
      return one(
        `UPDATE public.print_request_offers SET status = $2, updated_at = now()
          WHERE id = $1
          RETURNING id, request_id, maker_id, status, price_cents, currency`,
        [offerId, status],
      );
    },

    /**
     * Accepting one offer declines the rest, in the same statement.
     *
     * Leaving them `pending` would show four makers a job that is gone, and each of
     * them would be waiting on a reply that is never coming.
     */
    async declineOtherOffers({ requestId, keepOfferId = null }) {
      const result = await run(
        `UPDATE public.print_request_offers
            SET status = 'declined', updated_at = now()
          WHERE request_id = $1
            AND ($2::UUID IS NULL OR id <> $2::UUID)
            AND status = 'pending'`,
        [requestId, keepOfferId],
      );
      return result.rowCount;
    },

    async adjustOfferCount(requestId, delta) {
      return one(
        `UPDATE public.print_requests
            SET offer_count = GREATEST(0, offer_count + $2), updated_at = now()
          WHERE id = $1
          RETURNING offer_count`,
        [requestId, delta],
      );
    },
  };
}

export const printRequestDb = makePrintRequestDb();
