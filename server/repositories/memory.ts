import { JobRecord, ProviderRecord, CouponRecord, MessageRecord, UserRecord, RefreshTokenRecord } from "../domain/types";
import { Repositories } from "./interfaces";

/**
 * Implementação em memória — modo protótipo/demo (sem DATABASE_URL).
 * Mesmo contrato do Postgres; os dados somem ao reiniciar o processo.
 */

const seedProviders: ProviderRecord[] = [
  { id: "p1", name: "Carlos Silva",  category: "encanador",   rating: 4.9, jobsCount: 142, presence: "online",  location: { lat: -23.5505, lng: -46.6333 }, documentsVerified: true,  backgroundCheckStatus: "verified" },
  { id: "p2", name: "Ana Oliveira",  category: "eletricista", rating: 4.8, jobsCount: 98,  presence: "online",  location: { lat: -23.5540, lng: -46.6390 }, documentsVerified: true,  backgroundCheckStatus: "verified" },
  { id: "p3", name: "Marcos Souza",  category: "pintor",      rating: 4.7, jobsCount: 115, presence: "online",  location: { lat: -23.5470, lng: -46.6280 }, documentsVerified: true,  backgroundCheckStatus: "verified" },
  { id: "p4", name: "Juliana Santos",category: "marceneiro",  rating: 4.9, jobsCount: 76,  presence: "offline", location: { lat: -23.5590, lng: -46.6410 }, documentsVerified: false, backgroundCheckStatus: "pending" },
];

const seedCoupons: CouponRecord[] = [
  { code: "BENVINDO10",  discount: 10, type: "fixed",      active: true },
  { code: "QUEMFAZ20",   discount: 20, type: "percentage", active: true },
];

export function createMemoryRepositories(): Repositories {
  const jobs = new Map<string, JobRecord>();
  const providers = new Map<string, ProviderRecord>(seedProviders.map(p => [p.id, p]));
  const coupons = new Map<string, CouponRecord>(seedCoupons.map(c => [c.code, c]));
  const messages: MessageRecord[] = [];
  const users = new Map<string, UserRecord>();
  const refreshTokens = new Map<string, RefreshTokenRecord>();

  return {
    kind: "memory",

    jobs: {
      async create(job) { jobs.set(job.id, job); return job; },
      async findById(id) { return jobs.get(id) ?? null; },
      async update(id, patch) {
        const current = jobs.get(id);
        if (!current) return null;
        const updated = { ...current, ...patch, updatedAt: new Date().toISOString() };
        jobs.set(id, updated);
        return updated;
      },
      async listByClient(clientId, limit = 50) {
        return [...jobs.values()].filter(j => j.clientId === clientId).slice(-limit).reverse();
      },
      async listByProvider(providerId, limit = 50) {
        return [...jobs.values()].filter(j => j.providerId === providerId).slice(-limit).reverse();
      },
      async listByStatus(status, limit = 50) {
        return [...jobs.values()].filter(j => j.status === status).slice(-limit).reverse();
      },
    },

    providers: {
      async findById(id) { return providers.get(id) ?? null; },
      async list() { return [...providers.values()]; },
      async update(id, patch) {
        const current = providers.get(id);
        if (!current) return null;
        const updated = { ...current, ...patch };
        providers.set(id, updated);
        return updated;
      },
      async findAvailableByCategory(category) {
        return [...providers.values()].filter(
          p => p.category === category && p.presence === "online" && p.documentsVerified
        );
      },
    },

    coupons: {
      async list() { return [...coupons.values()].filter(c => c.active); },
      async findByCode(code) { return coupons.get(code.toUpperCase()) ?? null; },
      async create(coupon) { coupons.set(coupon.code, coupon); return coupon; },
      async delete(code) { return coupons.delete(code.toUpperCase()); },
    },

    messages: {
      async append(message) { messages.push(message); return message; },
      async listByJob(jobId, limit = 100) {
        return messages.filter(m => m.jobId === jobId).slice(-limit);
      },
    },

    users: {
      async create(user) { users.set(user.id, user); return user; },
      async findByEmail(email) {
        const lower = email.toLowerCase();
        return [...users.values()].find(u => u.email.toLowerCase() === lower) ?? null;
      },
      async findById(id) { return users.get(id) ?? null; },
      async countByRole(role) { return [...users.values()].filter(u => u.role === role).length; },
    },

    refreshTokens: {
      async create(token) { refreshTokens.set(token.id, token); return token; },
      async findByHash(tokenHash) {
        return [...refreshTokens.values()].find(t => t.tokenHash === tokenHash) ?? null;
      },
      async revoke(id) {
        const t = refreshTokens.get(id);
        if (t) t.revokedAt = new Date().toISOString();
      },
      async revokeAllForUser(userId) {
        for (const t of refreshTokens.values()) {
          if (t.userId === userId && !t.revokedAt) t.revokedAt = new Date().toISOString();
        }
      },
    },
  };
}
