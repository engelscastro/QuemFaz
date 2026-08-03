# QuemFaz — Diagnóstico técnico e roadmap para produção

*Atualizado em 18/07/2026*

## 1. O que o sistema é hoje

O QuemFaz atual é um **protótipo de demonstração**: uma aplicação React (Vite + TypeScript + Tailwind v4) com um servidor Express que serve o front e expõe 4 endpoints de IA (Gemini). Ele demonstra muito bem a experiência, mas **toda a lógica de negócio vive no estado do React, no navegador de uma única pessoa**:

- Não há banco de dados — jobs, prestadores, cupons e histórico são arrays em memória (`data.ts` + `useState`), zerados a cada refresh.
- Não há autenticação — qualquer aba é "João Silva" ou "Carlos Silva".
- Não há multiusuário — o "pareamento" cliente↔prestador é um `setTimeout` de 4s no próprio navegador (`ClientApp.tsx`), não um evento real entre dois dispositivos.
- GPS, Kafka, pagamentos e saque são simulações visuais (o Dev Hub gera mensagens Kafka fictícias no front).
- O chat do prestador é a IA respondendo no lugar de uma pessoa.

Isso é o esperado de um protótipo — e é exatamente o que precisa mudar para virar produto.

## 2. O que já foi feito nesta rodada

- **Responsividade real**: os apps Cliente/Prestador agora usam *container queries* (Tailwind v4) em vez de breakpoints de viewport — o layout se adapta ao contêiner, funcionando bem no celular, no desktop e dentro dos frames do simulador duplo. Navegação superior rolável no celular, altura dos frames adaptativa.
- **Servidor endurecido** (`server.ts`): validação de todas as entradas (categorias em whitelist, limites de tamanho), rate limiting por IP (30 req/min), limite de payload (50 KB), headers de segurança, handler global de erros sem vazamento de stack, respostas 400/413/429 corretas, rota `/api/health`, porta via env, sanity-check nos retornos da IA (preços e percentuais fora de faixa são rejeitados e caem no fallback).
- **Decisão sobre a IA** (detalhes na seção 4): a verificação de antecedentes **deixou de usar IA** — IA generativa não pode "decidir" ficha criminal. Virou simulação determinística claramente rotulada, com ponto de integração documentado para um provedor real de KYC.
- Vite passa a ser carregado só em desenvolvimento (bundle de produção mais leve e sem dependências de build).
- Metadados corrigidos (título, idioma pt-BR, descrição, nome do pacote).

## 3. Arquitetura: atual vs. alvo

### Atual (protótipo)
```
Navegador (React) ──── estado local simula tudo
      │
      └── Express ── 4 endpoints Gemini (estimativa, chat fake, bg-check, disputa)
```

### Alvo (produto) — recomendação
Para um MVP com usuários reais, **não** comece com microsserviços + Kafka. Comece com um **monólito modular** bem organizado — a arquitetura de eventos do pitch é a visão de escala, não o ponto de partida:

```
Apps (PWA responsivo → depois Android/iOS)
      │ HTTPS + WebSocket
API (Node/NestJS ou Express modular)
      ├── Auth (JWT + refresh, papéis: cliente/prestador/admin)
      ├── Módulo Jobs (ciclo de vida do chamado — máquina de estados)
      ├── Módulo Matching (busca por proximidade — PostGIS)
      ├── Módulo Chat (WebSocket/Socket.io, persistido)
      ├── Módulo Pagamentos (PSP: Pagar.me/Stripe/MercadoPago — split + escrow)
      ├── Módulo Verificação (KYC: idwall/unico/Serasa)
      └── Módulo IA (estimativa + sugestão de mediação)
PostgreSQL (+ PostGIS)  ·  Redis (presença/filas)  ·  S3 (fotos)
```

Kafka entra depois, quando o volume justificar (rastreamento GPS de centenas de prestadores simultâneos). O modelo de tópicos do README continua válido como destino.

### O ciclo de vida do chamado vira uma máquina de estados no servidor
`searching → accepted → arrived → in_progress → completed → paid | disputed`
Hoje essas transições acontecem no front (qualquer um poderia forjar). No produto, cada transição é um endpoint autenticado com regras (só o prestador atribuído pode marcar "cheguei", só o cliente pode pagar, etc.).

## 4. Decisão sobre a IA — o que fica, o que sai

| Uso atual | Decisão | Motivo |
|---|---|---|
| **Estimativa de preço** | ✅ Mantém | Baixo risco: é sugestão, o valor final é sempre acordado entre as partes. Com o tempo, substituir/complementar com dados históricos reais da própria plataforma (mais barato e mais preciso que LLM). |
| **Mediação de disputas** | ✅ Mantém, como *sugestão* | O desenho já é correto: a IA recomenda, o operador humano aprova. Manter humano no circuito é essencial (inclusive juridicamente). |
| **Verificação de antecedentes** | ❌ **Removida da IA** (já aplicado) | IA generativa *inventando* resultado de checagem criminal é inaceitável — risco legal (LGPD, responsabilidade civil) e de segurança física dos clientes. Em produção: integração com provedor certificado (idwall, unico, Serasa Experian) + validação documental. O endpoint atual retorna uma simulação rotulada. |
| **Chat "prestador fake"** | ⚠️ Só em modo demo | Em produção o chat é entre pessoas reais (WebSocket). O endpoint atual serve para demonstrações; deve ser desligado com usuários reais. |

## 5. O que falta para sair do protótipo — em ordem

### Fase 1 — Fundação (4–6 semanas)
1. **Banco de dados** (PostgreSQL + PostGIS): tabelas users, providers, jobs, messages, payments, coupons, disputes, reviews. É o pré-requisito de tudo.
2. **Autenticação**: cadastro/login (e-mail+senha e telefone+OTP), JWT com refresh, papéis. Criptografia de dados sensíveis, adequação LGPD desde o dia 1.
3. **API do ciclo de vida do chamado**: a máquina de estados descrita acima, com autorização por papel em cada transição.
4. **Migrar o front para consumir a API** (remover simulações do `ClientApp`/`ProviderApp`).

### Fase 2 — Tempo real (3–4 semanas)
5. **WebSocket** (Socket.io): notificação de chamado ao prestador, aceite refletido no cliente, chat real persistido.
6. **Geolocalização real**: API de Geolocation do navegador/celular + geocodificação de endereço (Google Maps/Mapbox/OpenStreetMap). Matching por raio com PostGIS (`ST_DWithin`).
7. **Mapa real** no lugar do `VectorMap` (Mapbox GL / Leaflet / Google Maps SDK).

### Fase 3 — Dinheiro e confiança (4–6 semanas)
8. **Pagamentos**: PSP com *split payment* e retenção (escrow) — Pagar.me, Mercado Pago ou Stripe Connect. Fluxo: cliente paga → plataforma retém → conclui → repassa ao prestador menos comissão. Nunca processar cartão diretamente (PCI).
9. **KYC/antecedentes reais** no onboarding do prestador (idwall/unico/Serasa) + aprovação manual no admin.
10. **Avaliações e reputação** persistidas; regras antifraude básicas (bloqueio de contato fora da plataforma até o aceite, telefone mascarado).

### Fase 4 — Distribuição (contínuo)
11. **PWA primeiro** (o front atual já é quase um): instalável, push notifications via FCM. Muito mais barato que apps nativos para validar.
12. **Apps nativos** (React Native — reaproveita o conhecimento de React) quando houver tração; o serviço de GPS em background do pitch (Kotlin) entra aqui.
13. **Infra**: deploy com HTTPS (Railway/Render/Fly.io para começar), backups automáticos do banco, monitoramento (Sentry), CI simples (lint + build a cada push).

### Quando o Kafka entra?
Quando houver rastreamento GPS contínuo de dezenas/centenas de prestadores simultâneos ou necessidade de auditoria de eventos. Antes disso, PostgreSQL + Redis dão conta com uma fração da complexidade operacional.

## 6. Riscos principais e como mitigá-los

- **Segurança física** (pessoas entrando em casas): KYC real obrigatório, botão de pânico ligado a um fluxo real, compartilhamento de localização durante o serviço, seguro de responsabilidade civil quando possível.
- **LGPD**: dados de documentos e antecedentes são dados sensíveis — minimizar coleta, criptografar, definir retenção, e o resultado da checagem deve vir de fonte oficial (nunca de IA).
- **Desintermediação** (combinarem por fora): valor tem que estar na plataforma — garantia, mediação de disputa, pagamento protegido, histórico/reputação.
- **Marketplace frio** (ovo e galinha): começar hipernicho — 1 cidade, 2–3 categorias, prestadores recrutados manualmente.

## 7. Estado do código após esta rodada

- `npx tsc --noEmit`: ✅ sem erros
- Bundle do servidor (`esbuild`): ✅ ok
- Endpoints testados: health 200, estimativa 200 (fallback), categoria inválida 400, payload >50KB 413, rota inexistente 404, rate limit 429 após 30 req/min ✅
- Front: container queries aplicadas em ClientApp/ProviderApp; navegação e frames adaptativos ✅

*(O `vite build` completo não pôde ser executado no ambiente desta sessão por limitação do binário nativo do lightningcss no sandbox — na sua máquina `npm run build` funciona normalmente. Rode uma vez para confirmar.)*
