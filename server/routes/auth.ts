import { Router, Request, Response, CookieOptions } from "express";
import { Repositories } from "../repositories/interfaces";
import { createAuthService, AuthError, TokenPair } from "../services/authService";
import { cleanString, ACCESS_COOKIE, REFRESH_COOKIE, authenticate } from "../middleware";
import { config } from "../config";

/**
 * Rotas de conta: cadastro, login, logout, renovação de sessão e "quem sou eu".
 *
 * Os tokens nunca voltam no corpo da resposta em JSON — só como cookies httpOnly + Secure
 * + SameSite=Strict, para que nenhum JavaScript (nem um XSS) consiga lê-los ou copiá-los para
 * localStorage. O cookie de sessão expira sozinho quando o navegador fecha (sem maxAge no
 * access token); o refresh token tem validade de dias mas pode ser revogado a qualquer momento
 * (logout, troca de senha, atividade suspeita).
 */

function cookieOpts(maxAgeMs?: number): CookieOptions {
  return {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: "strict",
    domain: config.cookieDomain,
    path: "/",
    ...(maxAgeMs ? { maxAge: maxAgeMs } : {}), // sem maxAge = cookie de sessão (some ao fechar a aba/navegador)
  };
}

function setSessionCookies(res: Response, tokens: TokenPair) {
  res.cookie(ACCESS_COOKIE, tokens.accessToken, cookieOpts());
  res.cookie(REFRESH_COOKIE, tokens.refreshToken, cookieOpts(tokens.refreshExpiresAt.getTime() - Date.now()));
}

function clearSessionCookies(res: Response) {
  res.clearCookie(ACCESS_COOKIE, cookieOpts());
  res.clearCookie(REFRESH_COOKIE, cookieOpts());
}

export function createAuthRouter(repos: Repositories): Router {
  const router = Router();
  const auth = createAuthService(repos);

  router.post("/register", async (req: Request, res: Response, next) => {
    try {
      const name = cleanString(req.body?.name, 80);
      const email = cleanString(req.body?.email, 160);
      const password = typeof req.body?.password === "string" ? req.body.password : "";
      const role = req.body?.role;
      if (!name || !email || !password || (role !== "client" && role !== "provider")) {
        return res.status(400).json({ error: "Nome, e-mail, senha e tipo de conta (client/provider) são obrigatórios." });
      }
      const { user, tokens } = await auth.register({ name, email, password, role });
      setSessionCookies(res, tokens);
      res.status(201).json({ id: user.id, name: user.name, email: user.email, role: user.role });
    } catch (err) {
      if (err instanceof AuthError) return res.status(err.httpStatus).json({ error: err.message });
      next(err);
    }
  });

  router.post("/login", async (req: Request, res: Response, next) => {
    try {
      const email = cleanString(req.body?.email, 160);
      const password = typeof req.body?.password === "string" ? req.body.password : "";
      if (!email || !password) {
        // Mesma mensagem genérica usada em credenciais erradas — não entrega qual campo falhou.
        return res.status(401).json({ error: "E-mail ou senha inválidos." });
      }
      const { user, tokens } = await auth.login(email, password);
      setSessionCookies(res, tokens);
      res.json({ id: user.id, name: user.name, email: user.email, role: user.role });
    } catch (err) {
      if (err instanceof AuthError) return res.status(err.httpStatus).json({ error: err.message });
      next(err);
    }
  });

  router.post("/refresh", async (req: Request, res: Response, next) => {
    try {
      const raw = req.cookies?.[REFRESH_COOKIE];
      if (!raw) return res.status(401).json({ error: "Sessão expirada. Faça login novamente." });
      const { tokens } = await auth.refresh(raw);
      setSessionCookies(res, tokens);
      res.json({ ok: true });
    } catch (err) {
      if (err instanceof AuthError) {
        clearSessionCookies(res);
        return res.status(err.httpStatus).json({ error: err.message });
      }
      next(err);
    }
  });

  router.post("/logout", async (req: Request, res: Response, next) => {
    try {
      await auth.logout(req.cookies?.[REFRESH_COOKIE]);
      clearSessionCookies(res);
      res.status(204).end();
    } catch (err) { next(err); }
  });

  router.get("/me", authenticate(repos, false), (req: Request, res: Response) => {
    if (!req.actor) return res.status(401).json({ error: "Não autenticado." });
    res.json({ id: req.actor.id, role: req.actor.role });
  });

  return router;
}
