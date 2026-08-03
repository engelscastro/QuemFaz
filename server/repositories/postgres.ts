import { Pool } from "pg";
import { JobRecord, ProviderRecord, CouponRecord, MessageRecord, UserRecord, RefreshTokenRecord } from "../domain/types";
import { Repositories } from "./interfaces";

/**
 * Implementação Postgres — ativada automaticamente quando DATABASE_URL existe.
 * Schema correspondente: db/schema.sql (rode-o uma vez no banco antes de usar).
 */

function rowToJob(r: any): JobRecord {
  return {
    id: r.id,
    clientId: r.client_id,
    clientName: r.client_name ?? "Cliente",
    providerId: r.provider_id,
    category: r.category,
    status: r.status,
    description: r.description,
    address: r.address,
    location: r.lat != null && r.lng != null ? { lat: Number(r.lat), lng: Number(r.lng) } : null,
    estimatedPrice: Number(r.estimated_price),
    finalPrice: r.final_price != null ? Number(r.final_price) : null,
    commissionPercent: Number(r.commission_percent),
    paymentMethod: r.payment_method,
    disputeReason: r.dispute_reason,
    refundPercent: r.refund_percent != null ? Number(r.refund_percent) : null,
    scheduledFor: r.scheduled_for ? (r.scheduled_for.toISOString?.() ?? String(r.scheduled_for)) : null,
    createdAt: r.created_at?.toISOString?.() ?? String(r.created_at),
    updatedAt: r.updated_at?.toISOString?.() ?? String(r.updated_at),
    startedAt: r.started_at ? (r.started_at.toISOString?.() ?? String(r.started_at)) : null,
    finishedAt: r.finished_at ? (r.finished_at.toISOString?.() ?? String(r.finished_at)) : null,
  };
}

function rowToProvider(r: any): ProviderRecord {
  return {
    id: r.id,
    name: r.name,
    category: r.category,
    rating: Number(r.rating),
    jobsCount: Number(r.jobs_count),
    presence: r.presence,
    location: r.lat != null && r.lng != null ? { lat: Number(r.lat), lng: Number(r.lng) } : null,
    documentsVerified: r.documents_verified,
    backgroundCheckStatus: r.background_check_status,
  };
}

const JOB_PATCH_COLUMNS: Record<string, string> = {
  providerId: "provider_id",
  status: "status",
  finalPrice: "final_price",
  paymentMethod: "payment_method",
  disputeReason: "dispute_reason",
  refundPercent: "refund_percent",
  startedAt: "started_at",
  finishedAt: "finished_at",
};

const PROVIDER_PATCH_COLUMNS: Record<string, string> = {
  presence: "presence",
  documentsVerified: "documents_verified",
  backgroundCheckStatus: "background_check_status",
  rating: "rating",
  jobsCount: "jobs_count",
};

export function createPostgresRepositories(databaseUrl: string): Repositories {
  const pool = new Pool({ connectionString: databaseUrl, max: 10 });

  pool.on("error", (err) => console.error("Erro no pool Postgres:", err.message));

  return {
    kind: "postgres",

    jobs: {
      async create(job) {
        await pool.query(
          `INSERT INTO jobs (id, client_id, client_name, provider_id, category, status, description, address,
                             lat, lng, estimated_price, final_price, commission_percent,
                             payment_method, dispute_reason, refund_percent, scheduled_for, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,now(),now())`,
          [job.id, job.clientId, job.clientName, job.providerId, job.category, job.status, job.description,
           job.address, job.location?.lat ?? null, job.location?.lng ?? null,
           job.estimatedPrice, job.finalPrice, job.commissionPercent,
           job.paymentMethod, job.disputeReason, job.refundPercent, job.scheduledFor]
        );
        return job;
      },
      async findById(id) {
        const { rows } = await pool.query(`SELECT * FROM jobs WHERE id = $1`, [id]);
        return rows[0] ? rowToJob(rows[0]) : null;
      },
      async update(id, patch) {
        const sets: string[] = [];
        const values: unknown[] = [];
        let i = 1;
        for (const [key, value] of Object.entries(patch)) {
          if (key === "location" && value && typeof value === "object") {
            const loc = value as { lat: number; lng: number };
            sets.push(`lat = $${i++}`, `lng = $${i++}`);
            values.push(loc.lat, loc.lng);
            continue;
          }
          const column = JOB_PATCH_COLUMNS[key];
          if (!column) continue;
          sets.push(`${column} = $${i++}`);
          values.push(value);
        }
        if (sets.length === 0) return this.findById(id);
        values.push(id);
        const { rows } = await pool.query(
          `UPDATE jobs SET ${sets.join(", ")}, updated_at = now() WHERE id = $${i} RETURNING *`,
          values
        );
        return rows[0] ? rowToJob(rows[0]) : null;
      },
      async listByClient(clientId, limit = 50) {
        const { rows } = await pool.query(
          `SELECT * FROM jobs WHERE client_id = $1 ORDER BY created_at DESC LIMIT $2`,
          [clientId, limit]
        );
        return rows.map(rowToJob);
      },
      async listByProvider(providerId, limit = 50) {
        const { rows } = await pool.query(
          `SELECT * FROM jobs WHERE provider_id = $1 ORDER BY created_at DESC LIMIT $2`,
          [providerId, limit]
        );
        return rows.map(rowToJob);
      },
      async listByStatus(status, limit = 50) {
        const { rows } = await pool.query(
          `SELECT * FROM jobs WHERE status = $1 ORDER BY created_at DESC LIMIT $2`,
          [status, limit]
        );
        return rows.map(rowToJob);
      },
    },

    providers: {
      async findById(id) {
        const { rows } = await pool.query(`SELECT * FROM providers WHERE id = $1`, [id]);
        return rows[0] ? rowToProvider(rows[0]) : null;
      },
      async list() {
        const { rows } = await pool.query(`SELECT * FROM providers ORDER BY name`);
        return rows.map(rowToProvider);
      },
      async update(id, patch) {
        const sets: string[] = [];
        const values: unknown[] = [];
        let i = 1;
        for (const [key, value] of Object.entries(patch)) {
          if (key === "location" && value && typeof value === "object") {
            const loc = value as { lat: number; lng: number };
            sets.push(`lat = $${i++}`, `lng = $${i++}`);
            values.push(loc.lat, loc.lng);
            continue;
          }
          const column = PROVIDER_PATCH_COLUMNS[key];
          if (!column) continue;
          sets.push(`${column} = $${i++}`);
          values.push(value);
        }
        if (sets.length === 0) return this.findById(id);
        values.push(id);
        const { rows } = await pool.query(
          `UPDATE providers SET ${sets.join(", ")} WHERE id = $${i} RETURNING *`,
          values
        );
        return rows[0] ? rowToProvider(rows[0]) : null;
      },
      async findAvailableByCategory(category) {
        // Com PostGIS: adicionar ST_DWithin(geog, $ponto, $raio) para busca por proximidade.
        const { rows } = await pool.query(
          `SELECT * FROM providers
           WHERE category = $1 AND presence = 'online' AND documents_verified = true`,
          [category]
        );
        return rows.map(rowToProvider);
      },
    },

    coupons: {
      async list() {
        const { rows } = await pool.query(`SELECT * FROM coupons WHERE active = true ORDER BY code`);
        return rows.map((r: any) => ({ code: r.code, discount: Number(r.discount), type: r.type, active: r.active }));
      },
      async findByCode(code) {
        const { rows } = await pool.query(`SELECT * FROM coupons WHERE code = $1`, [code.toUpperCase()]);
        const r = rows[0];
        return r ? { code: r.code, discount: Number(r.discount), type: r.type, active: r.active } : null;
      },
      async create(coupon) {
        await pool.query(
          `INSERT INTO coupons (code, discount, type, active) VALUES ($1,$2,$3,$4)
           ON CONFLICT (code) DO UPDATE SET discount = $2, type = $3, active = $4`,
          [coupon.code, coupon.discount, coupon.type, coupon.active]
        );
        return coupon;
      },
      async delete(code) {
        const { rowCount } = await pool.query(`DELETE FROM coupons WHERE code = $1`, [code.toUpperCase()]);
        return (rowCount ?? 0) > 0;
      },
    },

    messages: {
      async append(message) {
        await pool.query(
          `INSERT INTO messages (id, job_id, sender, text, created_at) VALUES ($1,$2,$3,$4,$5)`,
          [message.id, message.jobId, message.sender, message.text, message.createdAt]
        );
        return message;
      },
      async listByJob(jobId, limit = 100) {
        const { rows } = await pool.query(
          `SELECT * FROM messages WHERE job_id = $1 ORDER BY created_at ASC LIMIT $2`,
          [jobId, limit]
        );
        return rows.map((r: any) => ({
          id: r.id, jobId: r.job_id, sender: r.sender, text: r.text,
          createdAt: r.created_at?.toISOString?.() ?? String(r.created_at),
        }));
      },
    },

    users: {
      async create(user) {
        await pool.query(
          `INSERT INTO users (id, role, name, email, password_hash, created_at)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [user.id, user.role, user.name, user.email.toLowerCase(), user.passwordHash, user.createdAt]
        );
        return user;
      },
      async findByEmail(email) {
        const { rows } = await pool.query(`SELECT * FROM users WHERE email = $1`, [email.toLowerCase()]);
        const r = rows[0];
        return r ? rowToUser(r) : null;
      },
      async findById(id) {
        const { rows } = await pool.query(`SELECT * FROM users WHERE id = $1`, [id]);
        const r = rows[0];
        return r ? rowToUser(r) : null;
      },
      async countByRole(role) {
        const { rows } = await pool.query(`SELECT COUNT(*)::int AS n FROM users WHERE role = $1`, [role]);
        return rows[0]?.n ?? 0;
      },
    },

    refreshTokens: {
      async create(token) {
        await pool.query(
          `INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at, revoked_at, created_at)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [token.id, token.userId, token.tokenHash, token.expiresAt, token.revokedAt, token.createdAt]
        );
        return token;
      },
      async findByHash(tokenHash) {
        const { rows } = await pool.query(`SELECT * FROM refresh_tokens WHERE token_hash = $1`, [tokenHash]);
        const r = rows[0];
        return r ? rowToRefreshToken(r) : null;
      },
      async revoke(id) {
        await pool.query(`UPDATE refresh_tokens SET revoked_at = now() WHERE id = $1`, [id]);
      },
      async revokeAllForUser(userId) {
        await pool.query(
          `UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`,
          [userId]
        );
      },
    },
  };
}

function rowToUser(r: any): UserRecord {
  return {
    id: r.id,
    role: r.role,
    name: r.name,
    email: r.email,
    passwordHash: r.password_hash,
    createdAt: r.created_at?.toISOString?.() ?? String(r.created_at),
  };
}

function rowToRefreshToken(r: any): RefreshTokenRecord {
  return {
    id: r.id,
    userId: r.user_id,
    tokenHash: r.token_hash,
    expiresAt: r.expires_at?.toISOString?.() ?? String(r.expires_at),
    revokedAt: r.revoked_at ? (r.revoked_at.toISOString?.() ?? String(r.revoked_at)) : null,
    createdAt: r.created_at?.toISOString?.() ?? String(r.created_at),
  };
}
