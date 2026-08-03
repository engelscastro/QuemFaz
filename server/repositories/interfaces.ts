import { JobRecord, ProviderRecord, CouponRecord, MessageRecord, UserRecord, RefreshTokenRecord } from "../domain/types";

/**
 * Contratos de persistência. O resto do sistema só conhece estas interfaces —
 * a implementação (memória hoje, Postgres via DATABASE_URL) é intercambiável.
 */

export interface JobRepository {
  create(job: JobRecord): Promise<JobRecord>;
  findById(id: string): Promise<JobRecord | null>;
  update(id: string, patch: Partial<JobRecord>): Promise<JobRecord | null>;
  listByClient(clientId: string, limit?: number): Promise<JobRecord[]>;
  listByProvider(providerId: string, limit?: number): Promise<JobRecord[]>;
  listByStatus(status: JobRecord["status"], limit?: number): Promise<JobRecord[]>;
}

export interface ProviderRepository {
  findById(id: string): Promise<ProviderRecord | null>;
  list(): Promise<ProviderRecord[]>;
  update(id: string, patch: Partial<ProviderRecord>): Promise<ProviderRecord | null>;
  /** Prestadores online da categoria, para o matching. Com PostGIS vira busca por raio. */
  findAvailableByCategory(category: ProviderRecord["category"]): Promise<ProviderRecord[]>;
}

export interface CouponRepository {
  list(): Promise<CouponRecord[]>;
  findByCode(code: string): Promise<CouponRecord | null>;
  create(coupon: CouponRecord): Promise<CouponRecord>;
  delete(code: string): Promise<boolean>;
}

export interface MessageRepository {
  append(message: MessageRecord): Promise<MessageRecord>;
  listByJob(jobId: string, limit?: number): Promise<MessageRecord[]>;
}

export interface UserRepository {
  create(user: UserRecord): Promise<UserRecord>;
  findByEmail(email: string): Promise<UserRecord | null>;
  findById(id: string): Promise<UserRecord | null>;
  countByRole(role: UserRecord["role"]): Promise<number>;
}

export interface RefreshTokenRepository {
  create(token: RefreshTokenRecord): Promise<RefreshTokenRecord>;
  findByHash(tokenHash: string): Promise<RefreshTokenRecord | null>;
  revoke(id: string): Promise<void>;
  revokeAllForUser(userId: string): Promise<void>;
}

export interface Repositories {
  jobs: JobRepository;
  providers: ProviderRepository;
  coupons: CouponRepository;
  messages: MessageRepository;
  users: UserRepository;
  refreshTokens: RefreshTokenRepository;
  /** Identifica a implementação ativa (aparece no /api/health). */
  kind: "memory" | "postgres";
}
