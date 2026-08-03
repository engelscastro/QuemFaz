// Tipos de domínio do lado do servidor.
// Espelham as tabelas de db/schema.sql — a fonte da verdade em produção é o banco.

export const SERVICE_CATEGORIES = [
  "encanador", "eletricista", "pintor", "marceneiro",
  "servicos_gerais", "mudanca_frete", "pedreiro", "dedetizacao",
] as const;
export type ServiceCategory = (typeof SERVICE_CATEGORIES)[number];

export const JOB_STATUSES = [
  "searching", "accepted", "arrived", "in_progress",
  "completed", "paid", "disputed", "resolved", "cancelled",
] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface JobRecord {
  id: string;
  clientId: string;
  /** Denormalizado para exibição (em produção vem do join com users). */
  clientName: string;
  providerId: string | null;
  category: ServiceCategory;
  status: JobStatus;
  description: string;
  address: string;
  location: GeoPoint | null;
  estimatedPrice: number;
  finalPrice: number | null;
  commissionPercent: number;
  paymentMethod: "pix" | "card" | "cash" | null;
  disputeReason: string | null;
  refundPercent: number | null;
  /** Agendamento opcional (ISO). Null = atendimento imediato. */
  scheduledFor: string | null;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface ProviderRecord {
  id: string;
  name: string;
  category: ServiceCategory;
  rating: number;
  jobsCount: number;
  presence: "online" | "offline";
  location: GeoPoint | null;
  documentsVerified: boolean;
  backgroundCheckStatus: "pending" | "verified" | "failed";
}

export interface CouponRecord {
  code: string;
  discount: number;
  type: "percentage" | "fixed";
  active: boolean;
}

export interface MessageRecord {
  id: string;
  jobId: string;
  sender: "client" | "provider" | "system";
  text: string;
  createdAt: string;
}

export type UserRole = "client" | "provider" | "admin";

export interface UserRecord {
  id: string;
  role: UserRole;
  name: string;
  email: string;
  /** Hash bcrypt — a senha em texto puro nunca é armazenada nem loga. */
  passwordHash: string;
  createdAt: string;
}

export interface RefreshTokenRecord {
  id: string;
  userId: string;
  /** sha256 do token opaco — o valor em texto puro só existe no cookie do cliente. */
  tokenHash: string;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
}
