-- =============================================================
-- QuemFaz — Schema PostgreSQL
-- Rode uma vez no banco: psql "$DATABASE_URL" -f db/schema.sql
-- PostGIS (opcional, para matching por raio):
--   CREATE EXTENSION IF NOT EXISTS postgis;
--   e adicione: geog geography(Point, 4326) nas tabelas com lat/lng
-- =============================================================

-- Usuários (clientes, prestadores e admins compartilham a base de login)
CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  role          TEXT NOT NULL CHECK (role IN ('client', 'provider', 'admin')),
  name          TEXT NOT NULL,
  email         TEXT UNIQUE,
  phone         TEXT UNIQUE,
  password_hash TEXT,                    -- bcrypt/argon2 (Fase 1 - auth)
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Perfil do prestador (1:1 com users quando role = 'provider')
CREATE TABLE IF NOT EXISTS providers (
  id                       TEXT PRIMARY KEY,          -- = users.id em produção
  name                     TEXT NOT NULL,
  category                 TEXT NOT NULL CHECK (category IN (
    'encanador','eletricista','pintor','marceneiro',
    'servicos_gerais','mudanca_frete','pedreiro','dedetizacao')),
  rating                   NUMERIC(3,2) NOT NULL DEFAULT 5.0,
  jobs_count               INTEGER NOT NULL DEFAULT 0,
  presence                 TEXT NOT NULL DEFAULT 'offline' CHECK (presence IN ('online','offline')),
  lat                      DOUBLE PRECISION,
  lng                      DOUBLE PRECISION,
  documents_verified       BOOLEAN NOT NULL DEFAULT false,
  background_check_status  TEXT NOT NULL DEFAULT 'pending'
                           CHECK (background_check_status IN ('pending','verified','failed')),
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_providers_matching
  ON providers (category, presence, documents_verified);

-- Chamados — o coração do sistema (máquina de estados)
CREATE TABLE IF NOT EXISTS jobs (
  id                 TEXT PRIMARY KEY,
  client_id          TEXT NOT NULL,
  client_name        TEXT NOT NULL DEFAULT 'Cliente',
  provider_id        TEXT REFERENCES providers(id),
  category           TEXT NOT NULL,
  status             TEXT NOT NULL DEFAULT 'searching' CHECK (status IN (
    'searching','accepted','arrived','in_progress',
    'completed','paid','disputed','resolved','cancelled')),
  description        TEXT NOT NULL,
  address            TEXT NOT NULL,
  lat                DOUBLE PRECISION,
  lng                DOUBLE PRECISION,
  estimated_price    NUMERIC(10,2) NOT NULL,
  final_price        NUMERIC(10,2),
  commission_percent NUMERIC(5,2) NOT NULL DEFAULT 15,
  payment_method     TEXT CHECK (payment_method IN ('pix','card','cash')),
  dispute_reason     TEXT,
  refund_percent     INTEGER CHECK (refund_percent BETWEEN 0 AND 100),
  scheduled_for      TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  started_at         TIMESTAMPTZ,
  finished_at        TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_jobs_client   ON jobs (client_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_jobs_provider ON jobs (provider_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_jobs_status   ON jobs (status);

-- Sessões (refresh tokens) — permite invalidar login remotamente (logout / troca de senha)
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL,            -- sha256 do token — o token puro nunca é persistido
  expires_at  TIMESTAMPTZ NOT NULL,
  revoked_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON refresh_tokens (user_id);

-- Chat persistido por chamado
CREATE TABLE IF NOT EXISTS messages (
  id         TEXT PRIMARY KEY,
  job_id     TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  sender     TEXT NOT NULL CHECK (sender IN ('client','provider','system')),
  text       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_messages_job ON messages (job_id, created_at);

-- Cupons de desconto
CREATE TABLE IF NOT EXISTS coupons (
  code     TEXT PRIMARY KEY,
  discount NUMERIC(10,2) NOT NULL,
  type     TEXT NOT NULL CHECK (type IN ('percentage','fixed')),
  active   BOOLEAN NOT NULL DEFAULT true
);

-- Avaliações (Fase 3 — reputação)
CREATE TABLE IF NOT EXISTS reviews (
  id          TEXT PRIMARY KEY,
  job_id      TEXT NOT NULL REFERENCES jobs(id),
  reviewer    TEXT NOT NULL CHECK (reviewer IN ('client','provider')),
  rating      INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment     TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (job_id, reviewer)
);

-- Transações financeiras (Fase 3 — pagamentos com split/escrow)
CREATE TABLE IF NOT EXISTS payments (
  id             TEXT PRIMARY KEY,
  job_id         TEXT NOT NULL REFERENCES jobs(id),
  amount         NUMERIC(10,2) NOT NULL,
  method         TEXT NOT NULL CHECK (method IN ('pix','card','cash')),
  status         TEXT NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending','held','released','refunded','failed')),
  psp_reference  TEXT,               -- id da transação no PSP (Pagar.me/Stripe/MP)
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payments_job ON payments (job_id);

-- Seeds de demonstração (idempotentes)
INSERT INTO providers (id, name, category, rating, jobs_count, presence, lat, lng, documents_verified, background_check_status) VALUES
  ('p1', 'Carlos Silva',   'encanador',   4.9, 142, 'online',  -23.5505, -46.6333, true,  'verified'),
  ('p2', 'Ana Oliveira',   'eletricista', 4.8, 98,  'online',  -23.5540, -46.6390, true,  'verified'),
  ('p3', 'Marcos Souza',   'pintor',      4.7, 115, 'online',  -23.5470, -46.6280, true,  'verified'),
  ('p4', 'Juliana Santos', 'marceneiro',  4.9, 76,  'offline', -23.5590, -46.6410, false, 'pending')
ON CONFLICT (id) DO NOTHING;

INSERT INTO coupons (code, discount, type, active) VALUES
  ('BENVINDO10', 10, 'fixed',      true),
  ('QUEMFAZ20',  20, 'percentage', true)
ON CONFLICT (code) DO NOTHING;
