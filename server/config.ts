import dotenv from "dotenv";

dotenv.config();

export const config = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || "development",
  isProduction: process.env.NODE_ENV === "production",

  // Banco de dados: quando DATABASE_URL estiver definida, o sistema usa Postgres.
  // Sem ela, usa repositórios em memória (modo protótipo/demo).
  databaseUrl: process.env.DATABASE_URL || null,

  // IA (opcional — endpoints têm fallback sem a chave)
  geminiApiKey:
    process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY"
      ? process.env.GEMINI_API_KEY
      : null,
  geminiModel: process.env.GEMINI_MODEL || "gemini-3.5-flash",

  // Rate limiting geral (proteção básica contra abuso/varredura automatizada).
  // Obs.: o app faz polling legítimo bem mais frequente que uma navegação manual normal
  // (sincronização de chamado a cada 2,5s, descoberta de chamados do prestador a cada 3s,
  // envio de GPS a cada 3s — cada um gerando 1-3 requisições por ciclo). Em modo "Simulador
  // Duplo" (cliente + prestador na mesma aba/IP), isso soma bem mais que umas dezenas de
  // requisições por minuto em uso totalmente normal. Um limite baixo aqui barra o próprio
  // uso legítimo, não um ataque de força bruta (esse é coberto à parte, por conta, no login).
  rateWindowMs: 60_000,
  rateMax: 600,

  // ---------- Autenticação ----------
  // Segredo de assinatura dos JWTs. OBRIGATÓRIO em produção (o processo recusa subir sem ele).
  jwtSecret: process.env.JWT_SECRET || null,
  jwtAccessTtl: "15m",
  jwtRefreshDays: 7,

  // Cookies: domínio explícito em produção (ex.: ".quemfaz.app") para funcionar em subdomínios.
  cookieDomain: process.env.COOKIE_DOMAIN || undefined,

  // Admin inicial: criado automaticamente no primeiro boot se as duas variáveis existirem
  // e ainda não houver nenhum admin cadastrado. Depois do primeiro login, troque a senha.
  adminSeedEmail: process.env.ADMIN_EMAIL || null,
  adminSeedPassword: process.env.ADMIN_PASSWORD || null,

  // CORS: lista de origens permitidas, separadas por vírgula (ex.: "https://quemfaz.app,https://www.quemfaz.app").
  // Vazio = só same-origin (uso local/dev, já que front e back dividem o mesmo servidor Express+Vite).
  allowedOrigins: (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
} as const;

if (config.isProduction && !config.jwtSecret) {
  throw new Error(
    "JWT_SECRET não definido. Em produção o servidor não sobe sem um segredo de assinatura configurado."
  );
}
