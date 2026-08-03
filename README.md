# QuemFaz — Plataforma Digital de Serviços Residenciais

O **QuemFaz** é uma plataforma inspirada no modelo "Uber" para contratação e prestação de serviços residenciais (Encanamento, Elétrica, Pintura, Marcenaria, Serviços Gerais, Mudança/Frete, Pedreiro e Dedetização).

O sistema oferece solicitação imediata ou agendada, acompanhamento do profissional por GPS real em mapa com ruas reais, chat integrado, estimativa de preço por IA (opcional), e mediação de disputas com apoio de IA (decisão final sempre humana).

Este README documenta o estado **real e atual** do sistema (não uma visão aspiracional) — o que está implementado de fato, o que é simulado para fins de demonstração, como configurar e como rodar.

---

## Sumário
1. [Visão Geral do Sistema](#visão-geral-do-sistema)
2. [Guia do Usuário (Cliente)](#guia-do-usuário-cliente)
3. [Guia do Profissional (Prestador)](#guia-do-profissional-prestador)
4. [Painel do Administrador](#painel-do-administrador)
5. [Arquitetura Técnica](#arquitetura-técnica)
6. [Variáveis de Ambiente (`.env`)](#variáveis-de-ambiente-env)
7. [Como Rodar](#como-rodar)
8. [Segurança](#segurança)
9. [Termos de Uso e Privacidade (LGPD)](#termos-de-uso-e-privacidade-lgpd)
10. [O que é real vs. o que é simulado](#o-que-é-real-vs-o-que-é-simulado)
11. [Estrutura do Projeto](#estrutura-do-projeto)

---

## Visão Geral do Sistema

O ecossistema QuemFaz tem três frentes:

- **App do Cliente:** escolhe categoria, descreve o problema, informa/usa o endereço (com preenchimento automático via GPS + geocodificação reversa), recebe estimativa de preço, acompanha o prestador em tempo real no mapa (com a rota real pelas ruas), conversa por chat e paga ao final.
- **App do Prestador:** fica online/offline, recebe chamados da sua categoria, aceita ou recusa, navega até o cliente com rota real e ETA, registra fotos de antes/depois, ajusta preço quando necessário e acompanha seus ganhos.
- **Painel Administrativo:** protegido por login real (usuário/senha), com aprovação de prestadores, gestão de cupons, controle de comissão, feed de atividade, exportação CSV e mediação de disputas com apoio de IA.

Para demonstração, a aplicação também inclui um **Simulador Duplo** (Cliente e Prestador lado a lado na mesma tela, sincronizados de verdade via API) e um **Dev Hub** com telemetria — este último é uma vitrine visual/educativa e não expõe infraestrutura real (ver [seção 10](#o-que-é-real-vs-o-que-é-simulado)).

---

## Guia do Usuário (Cliente)

1. **Categoria:** escolha a especialidade (Encanador, Eletricista, Pintor, Marceneiro, Serviços Gerais, Mudança/Frete, Pedreiro, Dedetização).
2. **Endereço:** digite manualmente ou clique em "Usar minha localização (GPS)" — o sistema pega a posição do dispositivo e preenche o endereço automaticamente (rua, bairro, cidade, UF) via geocodificação reversa.
3. **Descrição e agendamento:** descreva o problema; escolha atendimento imediato ou agendado para uma data/hora futura.
4. **Estimativa de preço:** o sistema sugere uma faixa de valor (via IA, quando configurada, ou uma tabela padrão por categoria).
5. **Solicitação:** ao confirmar, o chamado é criado no servidor e fica visível para prestadores da categoria, online e verificados.
6. **Acompanhamento:** ao ser aceito, o cliente vê o mapa com a posição real do prestador, a rota pelas ruas até o endereço e o tempo estimado de chegada.
7. **Chat:** mensagens reais entre cliente e prestador, persistidas no servidor.
8. **Pagamento:** ao final, aplica cupom (se houver) e confirma o pagamento (Pix, cartão ou dinheiro — sem integração real de cobrança nesta versão).
9. **Avaliação e recibo:** avalia o prestador e pode emitir um recibo do serviço.
10. **Cancelamento/disputa:** o cliente pode cancelar um chamado ativo ou abrir uma disputa, que vai para mediação administrativa.

## Guia do Profissional (Prestador)

1. **Cadastro/onboarding:** assistente de 5 etapas (dados, categoria, documentos, selfie, revisão) — a aprovação final é feita pelo administrador.
2. **Disponibilidade:** alterna entre Online/Offline; enquanto online, o app busca novos chamados da sua categoria a cada poucos segundos.
3. **Alertas:** som, vibração e notificação do sistema (quando a permissão é concedida) ao surgir um novo chamado.
4. **Aceite ou recusa:** aceitar vincula o chamado a você; recusar apenas remove da sua lista (o chamado continua disponível para outros prestadores).
5. **Rastreamento GPS real:** ative o rastreamento do dispositivo — a posição é enviada ao servidor periodicamente e usada para calcular a rota real e o ETA até o cliente.
6. **Execução:** marca "Cheguei ao local", inicia o serviço (cronômetro real baseado no horário do servidor) e pode ajustar o valor final com justificativa, sujeito à aprovação do cliente.
7. **Fotos:** registra fotos de antes/depois do serviço.
8. **Finalização:** ao concluir e o cliente pagar, o chamado é arquivado no histórico e conta para as métricas de ganhos (painel com gráfico dos últimos 7 dias).
9. **Raio de atendimento:** ajustável e salvo no dispositivo.

## Painel do Administrador

Acesso protegido por login (e-mail/senha) — não é mais uma aba aberta.

- **Aprovação de prestadores:** aprova/rejeita a verificação de documentos (ação que exige sessão de admin autenticada no servidor).
- **Comissão:** ajusta a porcentagem cobrada por chamado.
- **Cupons:** cria e remove cupons de desconto (também exige sessão de admin).
- **Feed de atividade e exportação CSV:** histórico consolidado dos chamados.
- **Mediação de disputas:** a IA sugere uma decisão (reembolso total, parcial ou liberação ao prestador); o administrador revisa e executa — a decisão final é sempre humana.

---

## Arquitetura Técnica

O backend é um **monólito modular** (não microsserviços — ver seção 10 sobre o motivo): um processo Express único, organizado em camadas com responsabilidades bem separadas, o que facilita uma eventual extração futura em serviços independentes.

```
Rotas (server/routes/*.ts)       → validação HTTP, autenticação/autorização
  └─ Serviços (server/services/*.ts) → regras de negócio, máquina de estados do chamado
       └─ Repositórios (server/repositories/*.ts) → persistência intercambiável
```

- **Persistência:** em memória por padrão (dados somem ao reiniciar — bom para testar); com `DATABASE_URL` configurada, usa PostgreSQL automaticamente (schema em `db/schema.sql`).
- **Autenticação:** contas reais com senha em hash (bcrypt), sessão via JWT em cookie `httpOnly`/`Secure`/`SameSite=Strict` (inacessível a JavaScript), refresh token revogável no banco.
- **Mapa:** Leaflet + tiles do CartoDB (estilo minimalista, focado na malha viária) sobre dados do OpenStreetMap.
- **Geocodificação reversa:** Nominatim (OpenStreetMap), consultado pelo servidor.
- **Roteamento (melhor caminho):** OSRM (Open Source Routing Machine), consultado pelo servidor — desenha a rota real pelas ruas e calcula distância/ETA.
- **Sincronização entre dispositivos:** feita por *polling* (o app consulta o servidor a cada poucos segundos) — funcional para o estágio atual; WebSockets são o próximo passo natural para tempo real de verdade.
- **IA (Gemini, opcional):** usada para estimativa de preço e sugestão de mediação de disputas. Sem `GEMINI_API_KEY`, o sistema usa respostas padrão (fallback) e continua funcionando normalmente.
- **PWA:** manifest + service worker, instalável em iPhone e Android (exige HTTPS — em rede local, use um túnel como `ngrok` para testar a instalação no celular).

---

## Variáveis de Ambiente (`.env`)

O projeto usa um arquivo `.env` na raiz para configuração. **Esse arquivo nunca deve ser enviado ao repositório** — mesmo estando o repositório em modo privado, ele fica de fora do controle de versão (o `.gitignore` já exclui qualquer `.env*`, exceto o `.env.example`, que é só um modelo sem segredos reais).

Para configurar, copie o modelo e edite os valores:

```bash
cp .env.example .env
```

| Variável | Obrigatória? | Para que serve |
|---|---|---|
| `JWT_SECRET` | **Sim, em produção** (opcional em dev, mas recomendado sempre) | Segredo usado para assinar as sessões de login (JWT). Gere um valor aleatório forte com: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. Nunca reutilize o mesmo valor entre ambientes. |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Não (mas recomendado) | Se as duas estiverem definidas e ainda não existir nenhum admin cadastrado, o servidor cria essa conta automaticamente no primeiro boot. Troque a senha depois pelo painel, ou apague essas variáveis após o primeiro login. |
| `DATABASE_URL` | Não | String de conexão do PostgreSQL. Sem ela, o sistema roda com dados em memória (perde tudo ao reiniciar — ótimo para testar). Com ela, roda o schema uma vez: `psql "$DATABASE_URL" -f db/schema.sql`. |
| `GEMINI_API_KEY` | Não | Chave da API do Google Gemini, para estimativas de preço e mediação de disputa geradas por IA. Sem ela, o sistema usa respostas padrão e funciona normalmente. |
| `GEMINI_MODEL` | Não | Nome do modelo Gemini a usar (padrão já definido no código). |
| `PORT` | Não | Porta do servidor (padrão `3000`). |
| `COOKIE_DOMAIN` | Não | Domínio do cookie de sessão em produção (ex.: `.quemfaz.app`). Deixe vazio em desenvolvimento local. |
| `ALLOWED_ORIGINS` | Não | Lista de domínios (separados por vírgula) autorizados a chamar a API de um domínio diferente do da própria aplicação. Deixe vazio para uso local (o próprio app falando com o próprio servidor sempre funciona). |
| `APP_URL` | Não | URL pública da aplicação, usada em textos/links. |

Veja `.env.example` para o modelo completo com comentários.

---

## Como Rodar

### Pré-requisitos
Node.js 18 ou superior.

### Localmente, no seu computador

```bash
npm install                # só na primeira vez (ou quando dependências novas forem adicionadas)
cp .env.example .env       # depois edite o .env com seus valores (veja a seção acima)
npm run dev
```

Abra `http://localhost:3000`. Sem nenhuma configuração além do `JWT_SECRET`, o app já funciona por completo (dados em memória, IA com respostas padrão).

### Acessando de outro dispositivo na mesma rede
Use o IP da sua máquina em vez de `localhost` (ex.: `http://192.168.0.10:3000`).

### Instalando como PWA no celular (iPhone/Android)
A instalação como app (ícone na tela inicial) exige HTTPS. Para testar isso localmente, use um túnel como `ngrok`:
```bash
ngrok http 3000
```
Abra a URL HTTPS gerada pelo ngrok no navegador do celular e use "Adicionar à Tela de Início" (Safari/iOS) ou "Instalar app" (Chrome/Android).

### Produção

```bash
npm run build   # gera dist/ (front) e dist/server.cjs (backend)
npm start
```

Em produção, `JWT_SECRET` é obrigatório — o servidor recusa subir sem ele.

---

## Segurança

Resumo do que está implementado (detalhes técnicos nos comentários do próprio código, em `server/middleware.ts`, `server/services/authService.ts` e arquivos de rotas):

- Senhas em hash (bcrypt), nunca em texto puro.
- Sessão via JWT em cookie `httpOnly` + `Secure` (produção) + `SameSite=Strict` — inacessível a JavaScript no navegador.
- Refresh token revogável (logout invalida a sessão de verdade no servidor).
- Autorização por papel: ações administrativas sensíveis (aprovar prestador, gerenciar cupons, arbitrar disputa) exigem sessão de admin autenticada, não apenas um campo autodeclarado.
- CORS com lista de domínios permitidos (`ALLOWED_ORIGINS`) e same-origin sempre liberado.
- Content-Security-Policy e demais cabeçalhos de segurança HTTP.
- Rate limiting geral por IP e um limite mais restrito, por IP e por conta, em login/cadastro (proteção contra força bruta).
- Mensagens de erro genéricas em falhas de login (não revelam se um e-mail existe na base).
- Consultas ao banco sempre parametrizadas (sem interpolação de string — proteção contra SQL injection).
- Erros internos nunca vazam detalhes/stack trace para o cliente.

---

## Termos de Uso e Privacidade (LGPD)

O arquivo `QuemFaz_Termos_de_Uso_e_Privacidade_LGPD.docx`, na raiz do projeto, documenta — com base em revisão do próprio código — todos os dados pessoais coletados pelo sistema, a finalidade e base legal de cada tratamento, o compartilhamento com terceiros (ex.: envio de descrições à API do Gemini) e os direitos do titular conforme a LGPD. Contém campos entre colchetes (razão social, CNPJ, e-mail do encarregado) que precisam ser preenchidos antes de publicar o documento — recomenda-se revisão por advogado antes do uso comercial.

---

## O que é real vs. o que é simulado

Este projeto passou por uma evolução de protótipo de pitch para um sistema funcional, e nem tudo do material original de apresentação corresponde ao que existe hoje. Para não haver ambiguidade:

**Real e funcional:** backend Express com banco de dados opcional (Postgres), autenticação real, GPS real do dispositivo, mapa real com rota real (OSRM) e geocodificação real (Nominatim), chat real persistido, sincronização entre dispositivos via polling, PWA instalável, IA real (Gemini) para estimativa de preço e sugestão de mediação quando configurada.

**Simulado, para fins de demonstração:**
- **Verificação de antecedentes do prestador:** hoje é uma simulação determinística (não consulta bases criminais reais). A aprovação no painel reflete apenas conferência manual de documento.
- **Pagamento:** o fluxo registra a confirmação de pagamento no sistema, mas não há integração real com um provedor de pagamentos (PSP) nesta versão.
- **Dev Hub (Kafka/Android SDK):** o painel de telemetria e os trechos de código Android/Kotlin exibidos ali são uma vitrine educativa de uma arquitetura de referência (Kafka + microsserviços + app nativo) — **não existe** cluster Kafka, microsserviços separados ou app Android real rodando; tudo isso é gerado no próprio navegador para fins de demonstração conceitual. A arquitetura real hoje é o monólito modular descrito acima, desenhado para permitir essa evolução no futuro se e quando fizer sentido.

---

## Estrutura do Projeto

```
server.ts                        # Entrypoint do backend
server/config.ts                 # Configuração central (lê o .env)
server/middleware.ts             # Segurança: headers, CSP, CORS, rate limit, autenticação JWT
server/domain/                   # Tipos e máquina de estados do chamado
server/repositories/             # Persistência intercambiável (memory.ts / postgres.ts)
server/services/                 # Regras de negócio (jobService, authService)
server/routes/                   # Endpoints HTTP: jobs, providers, coupons, auth, ai, geocode, routing
db/schema.sql                    # Schema PostgreSQL (rode uma vez se usar DATABASE_URL)

src/App.tsx                      # Componente raiz, alterna entre os modos de visualização
src/api.ts                       # Cliente de API do front-end
src/types.ts                     # Tipos compartilhados do front-end
src/hooks/                       # useGeolocation, useLocalStorage, useInterval
src/components/ClientApp.tsx     # App do Cliente
src/components/ProviderApp.tsx   # App do Prestador
src/components/AdminPanel.tsx    # Painel Administrativo
src/components/AdminLogin.tsx    # Tela de login do admin
src/components/RealMap.tsx       # Mapa real (Leaflet) com rota e HUD
src/components/OnboardingWizard.tsx
src/components/DeveloperHub.tsx  # Vitrine conceitual (ver seção "O que é real vs. simulado")
public/manifest.webmanifest      # PWA
public/sw.js                     # Service worker
```
