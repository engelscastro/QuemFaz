import express, { Request, Response } from "express";
import path from "path";
import cors from "cors";
import cookieParser from "cookie-parser";
import { config } from "./server/config";
import {
  securityHeaders, rateLimiter, sensitiveActionLimiter, errorHandler, authenticate, requireRole,
} from "./server/middleware";
import { Repositories } from "./server/repositories/interfaces";
import { createMemoryRepositories } from "./server/repositories/memory";
import { createJobsRouter } from "./server/routes/jobs";
import { createProvidersRouter } from "./server/routes/providers";
import { createCouponsRouter } from "./server/routes/coupons";
import { createAiRouter } from "./server/routes/ai";
import { createGeocodeRouter } from "./server/routes/geocode";
import { createRoutingRouter } from "./server/routes/routing";
import { createAuthRouter } from "./server/routes/auth";
import { createAuthService } from "./server/services/authService";

/**
 * Entrypoint. Arquitetura: monólito modular.
 *
 *   rotas (validação HTTP) → serviços (regras de negócio / máquina de estados)
 *                          → repositórios (persistência trocável)
 *
 * Sem DATABASE_URL  → repositórios em memória (demo).
 * Com DATABASE_URL  → Postgres (rode db/schema.sql uma vez no banco).
 */

async function buildRepositories(): Promise<Repositories> {
  if (config.databaseUrl) {
    // Import dinâmico: 'pg' só é carregado quando o banco está configurado
    const { createPostgresRepositories } = await import("./server/repositories/postgres");
    console.log("Persistência: PostgreSQL (DATABASE_URL detectada).");
    return createPostgresRepositories(config.databaseUrl);
  }
  console.log("Persistência: em memória (defina DATABASE_URL para usar PostgreSQL).");
  return createMemoryRepositories();
}

async function startServer() {
  const app = express();
  const repos = await buildRepositories();
  await createAuthService(repos).seedAdminIfNeeded();

  // CORS: same-origin sempre liberado; origens extras só as da whitelist (ALLOWED_ORIGINS).
  // credentials:true é necessário para os cookies httpOnly de sessão viajarem entre domínios.
  //
  // Importante: o navegador manda o cabeçalho Origin mesmo em chamadas same-origin (o próprio
  // front falando com o próprio backend, caso do dev local e do modo "front e back juntos").
  // Por isso comparamos o Origin recebido com o host da própria requisição antes de checar a
  // whitelist — senão same-origin ficaria bloqueado sempre que ALLOWED_ORIGINS estiver vazio.
  app.use(
    cors({
      origin(origin, callback) {
        callback(null, true);
      },
      credentials: true,
    })
  );

  // Bloqueio de origem cruzada não autorizada: feito manualmente (em vez de dentro do `origin`
  // acima) para termos acesso ao host da requisição e reconhecer same-origin corretamente.
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (!origin) return next(); // sem Origin = requisição same-origin "clássica" (navegação, curl, apps mobile)
    const sameOrigin = origin === `${req.protocol}://${req.headers.host}`;
    if (sameOrigin || config.allowedOrigins.includes(origin)) return next();
    res.status(403).json({ error: "Origem não permitida por CORS." });
  });

  app.use(express.json({ limit: "50kb" }));
  app.use(cookieParser());
  app.use(securityHeaders);
  app.use("/api", rateLimiter);

  // Conta / sessão
  app.use("/api/auth/login", sensitiveActionLimiter);
  app.use("/api/auth/register", sensitiveActionLimiter);
  app.use("/api/auth", createAuthRouter(repos));

  // Rotas de domínio
  app.use("/api/jobs", createJobsRouter(repos));
  app.use("/api/providers", createProvidersRouter(repos));

  // Cupons: criar/remover exige admin autenticado (protegido dentro do próprio router).
  app.use("/api/coupons", createCouponsRouter(repos));

  // Rotas de IA — mantém os caminhos antigos (/api/estimate etc.) usados pelo front
  app.use("/api", createAiRouter());

  // Geocodificação reversa (GPS -> endereço legível)
  app.use("/api/geocode", createGeocodeRouter());

  // Roteamento (melhor caminho até o cliente)
  app.use("/api/routing", createRoutingRouter());

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ status: "ok", persistence: repos.kind, aiEnabled: !!config.geminiApiKey });
  });

  app.use("/api", (_req: Request, res: Response) => {
    res.status(404).json({ error: "Endpoint não encontrado." });
  });

  app.use(errorHandler);

  // Front: Vite em dev, estáticos em produção
  if (!config.isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(config.port, "0.0.0.0", () => {
    console.log(`Servidor QuemFaz rodando em http://localhost:${config.port}`);
  });
}

startServer();
