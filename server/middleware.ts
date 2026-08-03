import { Request, Response, NextFunction } from "express";
import { config } from "./config";
import { createAuthService, AuthError } from "./services/authService";
import { Repositories } from "./repositories/interfaces";

/** Headers de segurança básicos, incluindo CSP. */
export function securityHeaders(_req: Request, res: Response, next: NextFunction) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Permissions-Policy", "geolocation=(self), camera=(), microphone=()");
  // CSP: só o próprio servidor executa script; estilo inline liberado (Tailwind/ícones do mapa
  // usam style="" inline); tiles do OpenStreetMap liberados para imagens/conexões do mapa real.
  //
  // Em desenvolvimento, o próprio Vite injeta scripts inline e usa eval() para o hot-reload
  // (HMR) e para transformar módulos on-the-fly — sem 'unsafe-inline'/'unsafe-eval' em dev,
  // o navegador bloqueia o app inteiro (tela em branco, sem nenhum erro no terminal do servidor,
  // só no console do navegador). Em produção (arquivos já buildados, sem Vite) isso não é necessário.
  res.setHeader(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      config.isProduction ? "script-src 'self'" : "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline'",
      // images.unsplash.com: fotos de perfil de demonstração dos prestadores (src/data.ts)
      // *.basemaps.cartocdn.com: tiles do mapa (estilo minimalista, malha viária)
      "img-src 'self' data: https://tile.openstreetmap.org https://*.basemaps.cartocdn.com https://images.unsplash.com",
      config.isProduction
        ? "connect-src 'self' https://tile.openstreetmap.org https://*.basemaps.cartocdn.com"
        : "connect-src 'self' https://tile.openstreetmap.org https://*.basemaps.cartocdn.com ws:",
      "font-src 'self' data:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join("; ")
  );
  if (config.isProduction) {
    res.setHeader("Strict-Transport-Security", "max-age=63072000; includeSubDomains");
  }
  next();
}

/** Rate limiting simples em memória, por IP. */
const rateBuckets = new Map<string, { count: number; windowStart: number }>();

export function rateLimiter(req: Request, res: Response, next: NextFunction) {
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const now = Date.now();
  const bucket = rateBuckets.get(ip);

  if (!bucket || now - bucket.windowStart > config.rateWindowMs) {
    rateBuckets.set(ip, { count: 1, windowStart: now });
    return next();
  }
  bucket.count += 1;
  if (bucket.count > config.rateMax) {
    return res.status(429).json({ error: "Muitas requisições. Tente novamente em instantes." });
  }
  next();
}

setInterval(() => {
  const now = Date.now();
  for (const [ip, bucket] of rateBuckets) {
    if (now - bucket.windowStart > config.rateWindowMs * 2) rateBuckets.delete(ip);
  }
}, config.rateWindowMs).unref();

/**
 * Rate limit dedicado a rotas sensíveis (login, cadastro, recuperação de senha).
 * Mais restritivo que o global, e combinado por IP *e* por conta (e-mail) — assim um
 * ataque de força bruta contra uma única conta é barrado mesmo vindo de IPs diferentes,
 * e um IP compartilhado (ex.: NAT/rede corporativa) não trava outras contas legítimas.
 */
const WINDOW_MS = 15 * 60_000;
const MAX_PER_IP = 20;
const MAX_PER_ACCOUNT = 8;
const ipBuckets = new Map<string, { count: number; windowStart: number }>();
const accountBuckets = new Map<string, { count: number; windowStart: number }>();

function hit(map: Map<string, { count: number; windowStart: number }>, key: string, max: number): boolean {
  const now = Date.now();
  const bucket = map.get(key);
  if (!bucket || now - bucket.windowStart > WINDOW_MS) {
    map.set(key, { count: 1, windowStart: now });
    return true;
  }
  bucket.count += 1;
  return bucket.count <= max;
}

export function sensitiveActionLimiter(req: Request, res: Response, next: NextFunction) {
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const emailRaw = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : null;

  if (!hit(ipBuckets, ip, MAX_PER_IP)) {
    return res.status(429).json({ error: "Muitas tentativas. Tente novamente mais tarde." });
  }
  if (emailRaw && !hit(accountBuckets, emailRaw, MAX_PER_ACCOUNT)) {
    return res.status(429).json({ error: "Muitas tentativas para esta conta. Tente novamente mais tarde." });
  }
  next();
}

setInterval(() => {
  const now = Date.now();
  for (const [k, b] of ipBuckets) if (now - b.windowStart > WINDOW_MS * 2) ipBuckets.delete(k);
  for (const [k, b] of accountBuckets) if (now - b.windowStart > WINDOW_MS * 2) accountBuckets.delete(k);
}, WINDOW_MS).unref();

/**
 * PONTO DE AUTENTICAÇÃO (Fase 1 do roadmap).
 * Hoje: identifica o ator pelos campos do body (modo protótipo, sem senha).
 * Em produção: substituir por verificação de JWT e popular req.actor a partir do token.
 */
export interface Actor {
  id: string;
  role: "client" | "provider" | "admin";
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      actor?: Actor;
    }
  }
}

export function actorFromBody(req: Request, _res: Response, next: NextFunction) {
  const id = typeof req.body?.actorId === "string" ? req.body.actorId.slice(0, 60) : null;
  const role = req.body?.actorRole;
  if (id && (role === "client" || role === "provider" || role === "admin")) {
    req.actor = { id, role };
  }
  next();
}

export const ACCESS_COOKIE = "qf_access";
export const REFRESH_COOKIE = "qf_refresh";

/**
 * Autenticação real via JWT (cookie httpOnly). Usada nas rotas administrativas —
 * o token nunca fica acessível a JavaScript no navegador (proteção contra XSS roubando sessão).
 * `required=false` permite rotas que funcionam tanto autenticadas quanto anônimas.
 */
export function authenticate(repos: Repositories, required = true) {
  const auth = createAuthService(repos);
  return (req: Request, res: Response, next: NextFunction) => {
    const token = req.cookies?.[ACCESS_COOKIE];
    if (!token) {
      if (required) return res.status(401).json({ error: "Login necessário." });
      return next();
    }
    try {
      const identity = auth.verifyAccessToken(token);
      req.actor = { id: identity.id, role: identity.role };
      next();
    } catch (err) {
      if (err instanceof AuthError) return res.status(err.httpStatus).json({ error: err.message });
      if (required) return res.status(401).json({ error: "Sessão inválida ou expirada." });
      next();
    }
  };
}

/** Exige que o ator autenticado tenha um dos papéis informados (autorização, pós-autenticação). */
export function requireRole(...roles: Array<Actor["role"]>) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.actor || !roles.includes(req.actor.role)) {
      return res.status(403).json({ error: "Acesso não autorizado." });
    }
    next();
  };
}

/** Handler global de erros: nunca vaza stack para o cliente. */
export function errorHandler(
  err: Error & { type?: string; status?: number },
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  if (res.headersSent) return;
  if (err.type === "entity.too.large") {
    return res.status(413).json({ error: "Payload muito grande." });
  }
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "JSON inválido." });
  }
  console.error("Erro não tratado:", err);
  res.status(500).json({ error: "Erro interno do servidor." });
}

// ------- Helpers de validação compartilhados -------

export function cleanString(value: unknown, maxLen: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLen) return null;
  return trimmed;
}

export function cleanNumber(value: unknown, min: number, max: number): number | null {
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}
