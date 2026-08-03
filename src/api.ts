import { Job, Message, ServiceCategory } from './types';

/**
 * Camada de acesso à API do QuemFaz.
 * Identidades fixas do modo protótipo (substituídas pelo JWT na fase de auth):
 * o dispositivo do cliente age como 'c1' e o do prestador como 'p1'.
 */

export const DEMO_CLIENT = { id: 'c1', name: 'João Silva' } as const;
export const DEMO_PROVIDER_ID = 'p1';

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function http<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      // Necessário para os cookies httpOnly de sessão (login) viajarem com a requisição.
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiError('Servidor inacessível. Verifique se o backend está rodando (npm run dev).', 0);
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(data?.error || `Erro ${res.status} no servidor.`, res.status);
  }
  return data as T;
}

// ---------- Tipos de resposta do servidor ----------

export interface ServerJob {
  id: string;
  clientId: string;
  clientName: string;
  providerId: string | null;
  providerName?: string | null;
  category: ServiceCategory;
  status: string;
  description: string;
  address: string;
  location: { lat: number; lng: number } | null;
  estimatedPrice: number;
  finalPrice: number | null;
  commissionPercent: number;
  paymentMethod: 'pix' | 'card' | 'cash' | null;
  disputeReason: string | null;
  refundPercent: number | null;
  scheduledFor: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface ServerMessage {
  id: string;
  jobId: string;
  sender: 'client' | 'provider' | 'system';
  text: string;
  createdAt: string;
}

export interface ServerProvider {
  id: string;
  name: string;
  category: ServiceCategory;
  rating: number;
  jobsCount: number;
  presence: 'online' | 'offline';
  location: { lat: number; lng: number } | null;
  documentsVerified: boolean;
}

export interface ServerCoupon {
  code: string;
  discount: number;
  type: 'percentage' | 'fixed';
  active: boolean;
}

type Role = 'client' | 'provider' | 'admin';
export type JobAction = 'accept' | 'arrive' | 'start' | 'complete' | 'pay' | 'dispute' | 'resolve' | 'cancel';

// ---------- Mapeadores servidor -> front ----------

export function mapMessages(list: ServerMessage[]): Message[] {
  return list.map((m) => ({
    id: m.id,
    sender: m.sender,
    text: m.text,
    timestamp: new Date(m.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
  }));
}

/**
 * Converte o job do servidor para o formato do front,
 * preservando os campos que só existem localmente (fotos, logs, avaliação).
 */
export function mapServerJob(s: ServerJob, prev?: Job | null, messages?: Message[]): Job {
  const status =
    s.status === 'resolved' ? 'completed'
    : s.status === 'paid' ? 'completed'
    : (s.status as Job['status']);

  const paymentStatus: Job['paymentStatus'] =
    s.status === 'paid' ? 'paid'
    : s.status === 'resolved' ? 'refunded'
    : 'pending';

  return {
    id: s.id,
    clientId: s.clientId,
    clientName: s.clientName || prev?.clientName || 'Cliente',
    providerId: s.providerId,
    providerName: s.providerName ?? prev?.providerName ?? null,
    category: s.category,
    status,
    description: s.description,
    address: s.address,
    location: prev?.location || { x: 50, y: 50 },
    geo: s.location ?? prev?.geo ?? null,
    providerGeo: prev?.providerGeo ?? null,
    estimatedPrice: Math.round(s.estimatedPrice),
    finalPrice: s.finalPrice != null ? Math.round(s.finalPrice) : null,
    paymentMethod: s.paymentMethod || prev?.paymentMethod || 'pix',
    paymentStatus,
    createdAt: s.createdAt,
    startedAt: s.startedAt || undefined,
    finishedAt: s.finishedAt || undefined,
    scheduledFor: s.scheduledFor || prev?.scheduledFor,
    chatHistory: messages ?? prev?.chatHistory ?? [],
    commissionPercent: s.commissionPercent,
    disputeReason: s.disputeReason || prev?.disputeReason,
    disputeResolved: s.status === 'resolved' ? true : prev?.disputeResolved,
    logs: prev?.logs ?? [],
    ratingFromClient: prev?.ratingFromClient,
    reviewFromClient: prev?.reviewFromClient,
    workPhotosBefore: prev?.workPhotosBefore,
    workPhotosAfter: prev?.workPhotosAfter,
    synced: true,
  };
}

/** true se o status do servidor indica que o chamado foi cancelado. */
export function isCancelled(s: ServerJob): boolean {
  return s.status === 'cancelled';
}

// ---------- Operações ----------

export const api = {
  // Chamados
  createJob(input: {
    category: ServiceCategory;
    description: string;
    address: string;
    estimatedPrice: number;
    location?: { lat: number; lng: number } | null;
    couponCode?: string | null;
    scheduledFor?: string | null;
  }) {
    return http<{ job: ServerJob; candidates: { id: string; name: string; rating: number }[] }>(
      'POST', '/api/jobs', {
        actorId: DEMO_CLIENT.id,
        actorRole: 'client',
        clientName: DEMO_CLIENT.name,
        ...input,
      }
    );
  },

  getJob(id: string) {
    return http<ServerJob>('GET', `/api/jobs/${encodeURIComponent(id)}`);
  },

  listSearchingJobs() {
    return http<ServerJob[]>('GET', '/api/jobs?status=searching');
  },

  transition(
    id: string,
    action: JobAction,
    actor: { id: string; role: Role },
    extra: { finalPrice?: number; paymentMethod?: 'pix' | 'card' | 'cash'; disputeReason?: string; refundPercent?: number } = {}
  ) {
    return http<ServerJob>('POST', `/api/jobs/${encodeURIComponent(id)}/${action}`, {
      actorId: actor.id,
      actorRole: actor.role,
      ...extra,
    });
  },

  // Chat
  getMessages(jobId: string) {
    return http<ServerMessage[]>('GET', `/api/jobs/${encodeURIComponent(jobId)}/messages`);
  },

  sendMessage(jobId: string, actor: { id: string; role: Role }, text: string) {
    return http<ServerMessage>('POST', `/api/jobs/${encodeURIComponent(jobId)}/messages`, {
      actorId: actor.id,
      actorRole: actor.role,
      text,
    });
  },

  // Prestadores
  getProvider(id: string) {
    return http<ServerProvider>('GET', `/api/providers/${encodeURIComponent(id)}`);
  },

  setPresence(id: string, presence: 'online' | 'offline') {
    return http<ServerProvider>('PATCH', `/api/providers/${encodeURIComponent(id)}/presence`, { presence });
  },

  sendLocation(id: string, lat: number, lng: number) {
    return http<{ ok: boolean; receivedAt: string }>('PATCH', `/api/providers/${encodeURIComponent(id)}/location`, { lat, lng });
  },

  // Geocodificação reversa: coordenadas -> endereço legível (rua, bairro, cidade, UF)
  reverseGeocode(lat: number, lng: number) {
    return http<{ address: string }>('GET', `/api/geocode/reverse?lat=${lat}&lng=${lng}`);
  },

  // Roteamento: melhor caminho (ruas reais) entre dois pontos
  getRoute(from: { lat: number; lng: number }, to: { lat: number; lng: number }, profile: 'driving' | 'walking' | 'cycling' = 'driving') {
    return http<{ coordinates: { lat: number; lng: number }[]; distanceKm: number; durationMin: number; profile: string }>(
      'GET',
      `/api/routing/route?fromLat=${from.lat}&fromLng=${from.lng}&toLat=${to.lat}&toLng=${to.lng}&profile=${profile}`
    );
  },

  // Cupons
  listCoupons() {
    return http<ServerCoupon[]>('GET', '/api/coupons');
  },

  validateCoupon(code: string) {
    return http<ServerCoupon>('POST', '/api/coupons/validate', { code });
  },

  createCoupon(coupon: { code: string; discount: number; type: 'percentage' | 'fixed' }) {
    return http<ServerCoupon>('POST', '/api/coupons', coupon);
  },

  deleteCoupon(code: string) {
    return http<void>('DELETE', `/api/coupons/${encodeURIComponent(code)}`);
  },

  // Conta / sessão — o token nunca passa por aqui: fica só no cookie httpOnly definido pelo servidor.
  auth: {
    login(email: string, password: string) {
      return http<{ id: string; name: string; email: string; role: Role }>('POST', '/api/auth/login', { email, password });
    },
    logout() {
      return http<void>('POST', '/api/auth/logout');
    },
    me() {
      return http<{ id: string; role: Role }>('GET', '/api/auth/me');
    },
  },
};
