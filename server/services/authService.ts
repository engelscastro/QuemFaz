import crypto from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { Repositories } from "../repositories/interfaces";
import { config } from "../config";
import { UserRecord, UserRole } from "../domain/types";

/**
 * Serviço de autenticação.
 *
 * Estratégia:
 *  - Senha: hash bcrypt (nunca texto puro, nunca reversível).
 *  - Sessão: um par de tokens.
 *      access token  (JWT curto, 15min) — vai num cookie httpOnly; usado em toda requisição.
 *      refresh token (opaco, 7 dias)    — vai num cookie httpOnly; guardado no banco só como
 *                                          hash sha256, para poder ser invalidado (logout,
 *                                          troca de senha, uso suspeito) sem esperar expirar.
 *  - Mensagens de erro de login são sempre genéricas (evita enumeração de usuários por e-mail).
 */

export class AuthError extends Error {
  constructor(message: string, public httpStatus: number) {
    super(message);
  }
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
}

function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function requireSecret(): string {
  if (!config.jwtSecret) {
    // Só chega aqui em dev sem JWT_SECRET configurado (produção já recusa subir sem ele).
    throw new AuthError("Autenticação não configurada no servidor (JWT_SECRET ausente).", 500);
  }
  return config.jwtSecret;
}

export function createAuthService(repos: Repositories) {
  async function issueTokens(user: UserRecord): Promise<TokenPair> {
    const accessToken = jwt.sign(
      { sub: user.id, role: user.role, name: user.name },
      requireSecret(),
      { expiresIn: config.jwtAccessTtl }
    );

    const rawRefresh = crypto.randomBytes(48).toString("hex");
    const refreshExpiresAt = new Date(Date.now() + config.jwtRefreshDays * 24 * 60 * 60 * 1000);
    await repos.refreshTokens.create({
      id: `rt_${Date.now()}_${crypto.randomBytes(6).toString("hex")}`,
      userId: user.id,
      tokenHash: sha256(rawRefresh),
      expiresAt: refreshExpiresAt.toISOString(),
      revokedAt: null,
      createdAt: new Date().toISOString(),
    });

    return { accessToken, refreshToken: rawRefresh, refreshExpiresAt };
  }

  return {
    /** Cadastro de cliente ou prestador. Admin nunca nasce por auto-cadastro público. */
    async register(input: { name: string; email: string; password: string; role: Extract<UserRole, "client" | "provider"> }) {
      const email = input.email.trim().toLowerCase();
      const existing = await repos.users.findByEmail(email);
      if (existing) {
        // Mensagem genérica: não revela que o e-mail já está cadastrado.
        throw new AuthError("Não foi possível concluir o cadastro com os dados informados.", 400);
      }
      if (input.password.length < 8) {
        throw new AuthError("A senha precisa ter pelo menos 8 caracteres.", 400);
      }
      const passwordHash = await bcrypt.hash(input.password, 12);
      const user: UserRecord = {
        id: `u_${Date.now()}_${crypto.randomBytes(6).toString("hex")}`,
        role: input.role,
        name: input.name.trim().slice(0, 80),
        email,
        passwordHash,
        createdAt: new Date().toISOString(),
      };
      await repos.users.create(user);
      const tokens = await issueTokens(user);
      return { user, tokens };
    },

    async login(email: string, password: string) {
      const generic = () => new AuthError("E-mail ou senha inválidos.", 401);
      const user = await repos.users.findByEmail(email.trim().toLowerCase());
      if (!user) {
        // Custo de comparação equivalente ao caso "usuário existe", pra não vazar timing.
        await bcrypt.compare(password, "$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidin");
        throw generic();
      }
      const ok = await bcrypt.compare(password, user.passwordHash);
      if (!ok) throw generic();
      const tokens = await issueTokens(user);
      return { user, tokens };
    },

    /** Rotaciona o refresh token: o antigo é revogado e um novo par é emitido. */
    async refresh(rawRefreshToken: string) {
      const invalid = () => new AuthError("Sessão expirada. Faça login novamente.", 401);
      const record = await repos.refreshTokens.findByHash(sha256(rawRefreshToken));
      if (!record || record.revokedAt || new Date(record.expiresAt).getTime() < Date.now()) {
        throw invalid();
      }
      const user = await repos.users.findById(record.userId);
      if (!user) throw invalid();
      await repos.refreshTokens.revoke(record.id);
      const tokens = await issueTokens(user);
      return { user, tokens };
    },

    async logout(rawRefreshToken: string | undefined) {
      if (!rawRefreshToken) return;
      const record = await repos.refreshTokens.findByHash(sha256(rawRefreshToken));
      if (record) await repos.refreshTokens.revoke(record.id);
    },

    /** Invalida todas as sessões ativas do usuário (ex.: troca de senha, atividade suspeita). */
    async logoutAll(userId: string) {
      await repos.refreshTokens.revokeAllForUser(userId);
    },

    verifyAccessToken(token: string): { id: string; role: UserRole; name: string } {
      try {
        const payload = jwt.verify(token, requireSecret()) as jwt.JwtPayload;
        return { id: String(payload.sub), role: payload.role as UserRole, name: String(payload.name || "") };
      } catch {
        throw new AuthError("Sessão inválida ou expirada.", 401);
      }
    },

    /** Cria o admin inicial no primeiro boot, se configurado via env e ainda não existir nenhum. */
    async seedAdminIfNeeded() {
      if (!config.adminSeedEmail || !config.adminSeedPassword) return;
      const adminCount = await repos.users.countByRole("admin");
      if (adminCount > 0) return;
      const passwordHash = await bcrypt.hash(config.adminSeedPassword, 12);
      await repos.users.create({
        id: `u_admin_${crypto.randomBytes(6).toString("hex")}`,
        role: "admin",
        name: "Administrador",
        email: config.adminSeedEmail.trim().toLowerCase(),
        passwordHash,
        createdAt: new Date().toISOString(),
      });
      console.log(`Admin inicial criado (${config.adminSeedEmail}). Troque a senha após o primeiro login.`);
    },
  };
}
