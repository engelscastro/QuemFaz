# 🛠️ QuemFaz - Plataforma Digital de Serviços Residenciais

O **QuemFaz** é uma plataforma digital inovadora inspirada no modelo "Uber" para contratação e prestação de serviços residenciais gerais e reparos domésticos (como Encanamento, Elétrica, Pintura, Marcenaria, Serviços Gerais, Mudança/Frete, Pedreiro e Dedetização).

O sistema foi desenhado para oferecer agendamento imediato, pareamento geográfico inteligente em tempo real, acompanhamento do profissional por GPS, chat integrado, pagamentos digitais seguros e mediação de conflitos automatizada por Inteligência Artificial (Gemini API).

---

## 📱 Sumário
1. [Visão Geral do Sistema](#-visão-geral-do-sistema)
2. [Guia do Usuário (Cliente)](#-guia-do-usuário-cliente)
3. [Guia do Profissional (Prestador)](#-guia-do-profissional-prestador)
4. [Painel do Administrador (Gestão & IA)](#-painel-do-administrador-gestão--ia)
5. [Guia do Desenvolvedor (Técnico & Arquitetura)](#-guia-do-desenvolvedor-técnico--arquitetura)
   - [Arquitetura de Microsserviços Reativos](#arquitetura-de-microsserviços-reativos)
   - [Modelagem de Tópicos do Apache Kafka](#modelagem-de-tópicos-do-apache-kafka)
   - [Android SDK (Serviço de GPS em Kotlin)](#android-sdk-serviço-de-gps-em-kotlin)
   - [Estrutura do Código & Tecnologias](#estrutura-do-código--tecnologias)
6. [Instruções de Inicialização e Desenvolvimento](#-instruções-de-inicialização-e-desenvolvimento)

---

## 🏛️ Visão Geral do Sistema

O ecossistema QuemFaz é composto por três frentes de atuação sincronizadas:
*   **Aplicativo do Cliente (Android/iOS):** Onde o cliente escolhe categorias, detalha problemas (fotos/texto), solicita prestadores instantaneamente, acompanha no mapa em tempo real e efetua o pagamento seguro.
*   **Aplicativo do Prestador (Android/iOS):** Onde encanadores, eletricistas e pintores gerenciam sua disponibilidade (ficar Online), recebem chamados com distância/preço estimado, navegam até o cliente, utilizam o cronômetro de serviço e recebem repasses.
*   **Painel Administrativo Web:** Interface de gestão para aprovação de fichas de novos parceiros (antepassados criminais e biometria), configuração de taxas/comissões, cadastro de cupons de desconto e arbitragem de disputas operadas pelo Gemini AI.

Para fins de demonstração rápida e interatividade completa, a aplicação web inclui o **Simulador Duplo (Lado a Lado)**. Este simulador renderiza o App do Cliente e o App do Prestador em telas de smartphones simuladas na mesma página, compartilhando o estado reativo da "corrida" instantaneamente. Também dispõe do **Dev Hub**, um terminal de telemetria que exibe as mensagens trafegadas no barramento de eventos **Kafka** e os snippets oficiais do **Android SDK**.

---

## 👤 Guia do Usuário (Cliente)

Como contratar um serviço residencial em minutos:

1.  **Escolha da Categoria:** Na tela inicial, o cliente seleciona a especialidade necessária (Encanamento, Elétrica, Pintura, Marcenaria ou Serviços Gerais).
2.  **Descrição do Problema:** O cliente preenche o endereço do imóvel e descreve o reparo necessário. É possível fazer o upload ou simulação de envio de fotos do problema (por exemplo, uma torneira vazando).
3.  **Orçamento Dinâmico:** O sistema calcula instantaneamente uma estimativa de preço baseada na complexidade e geolocalização.
4.  **Agendamento Imediato ("Chamar"):** Ao clicar em "Chamar Profissional", o chamado entra em estado de busca (`searching`). Um radar visual é ativado, disparando eventos no barramento do sistema para alertar prestadores próximos no App do Prestador.
5.  **Acompanhamento em Tempo Real:** Assim que um profissional aceita, o cliente visualiza o nome, foto, avaliação e a movimentação em tempo real do prestador no mapa.
6.  **Chat Integrado:** Cliente e prestador podem conversar em tempo real para alinhar detalhes de acesso, ferramentas e horários.
7.  **Execução & Timer:** O cliente acompanha o momento em que o prestador chega ao local e inicia o cronômetro do serviço.
8.  **Pagamento Seguro:** Concluído o reparo, o cliente recebe o fechamento do valor (podendo aplicar cupons ativos como `CASA10` ou `REPARO20`). O pagamento pode ser feito via PIX, Cartão de Crédito ou Dinheiro diretamente pela plataforma.
9.  **Avaliação:** O cliente avalia o prestador de 1 a 5 estrelas e deixa um comentário, retroalimentando o algoritmo de segurança e reputação.

---

## 🛠️ Guia do Profissional (Prestador)

Como trabalhar e gerar renda na plataforma:

1.  **Registro de Credenciais:** Prestadores passam por uma triagem obrigatória no cadastro. Devem enviar documento de identidade (RG/CPF) e certidões criminais negativas para aprovação do administrador do app.
2.  **Disponibilidade Dinâmica:** O profissional pode alternar entre os estados **Online** (pronto para receber serviços) e **Offline** através do botão de status no topo do seu app.
3.  **Recebimento de Chamados:** Quando um cliente próximo solicita um serviço da sua especialidade, o prestador recebe um alerta vibratório/sonoro contendo a descrição do problema, foto enviada, distância em quilômetros e o valor estimado do serviço.
4.  **Aceite ou Recusa:** O prestador pode aceitar o chamado de imediato ou recusá-lo, justificando o motivo da recusa (ex: "Muito longe", "Ferramenta inadequada").
5.  **Navegação e Chegada:** O prestador visualiza a rota até o cliente no mapa. Ao chegar à residência, clica em **"Cheguei ao Local"**, notificando o cliente.
6.  **Execução com Timer:** Ao iniciar o trabalho, o prestador clica em **"Iniciar Serviço"**. Um cronômetro de precisão monitora a duração da atividade.
7.  **Ajuste de Orçamento (Se necessário):** Caso o prestador identifique complicações não previstas (ex: cano de cobre rompido na parede), ele pode propor um novo valor final com justificativa técnica. O cliente aprova o ajuste de valor na hora no seu respectivo aplicativo.
8.  **Finalização e Repasse:** Ao concluir, o prestador encerra o serviço. O saldo é creditado em sua carteira virtual, já deduzindo a comissão padrão da plataforma (calculada dinamicamente com base nas políticas da empresa).

---

## 💼 Painel do Administrador (Gestão & IA)

O centro de controle operacional da plataforma oferece:

1.  **Métricas Financeiras Globais:**
    *   **Faturamento do App:** Soma total arrecadada através da taxa de comissão sobre serviços concluídos.
    *   **Volume Transacionado:** O montante financeiro total movimentado entre clientes e prestadores.
    *   **Indicadores em Tempo Real:** Quantidade de serviços em andamento ativo e contestações abertas.
2.  **Gestão e Aprovação de Credenciais:** Listagem de prestadores cadastrados com status da verificação de antecedentes. O administrador visualiza fotos, histórico de avaliações e aprova/rejeita documentos com um clique.
3.  **Controle de Taxas:** Slider interativo para ajustar a porcentagem de comissão cobrada pelo app (entre 5% e 30% por transação).
4.  **Gestão de Campanhas de Desconto (Cupons):** Formulário completo para criar, cadastrar e deletar cupons promocionais ativos por porcentagem (%) ou valor fixo (R$).
5.  **Árbitro de Conflitos via Inteligência Artificial (Gemini AI):**
    *   Em caso de desacordo (ex: cliente contesta que o serviço não cobriu o vazamento completo, e o prestador alega que o reparo extra estava fora do escopo original), o administrador pode acionar o **Árbitro de IA**.
    *   O Gemini analisa detalhadamente o escopo do chamado, a justificativa da disputa, as alegações de ambas as partes e o **histórico completo do chat de mensagens**.
    *   A IA retorna uma decisão neutra e legalmente justificada, sugerindo a divisão exata de reembolso ao cliente e repasse ao prestador (ex: reembolso de 40% ao cliente por pequenos danos e repasse de 60% ao prestador pelas horas trabalhadas).
    *   O administrador clica em **"Aprovar e Executar Devolução Financeira"** para liquidar o saldo e arquivar a disputa.

---

## 💻 Guia do Desenvolvedor (Técnico & Arquitetura)

### Arquitetura de Microsserviços Reativos

O QuemFaz foi planejado sob os preceitos de arquiteturas orientadas a eventos de baixíssima latência (EDA - *Event-Driven Architecture*), essenciais para soluções estilo "on-demand" (Uber-like).

```
[ App Cliente ]  <-- WebSocket Gateway -->  [ API Gateway / BFF ]
[ App Prestador ] <--                      |
                                           v
                                    [ Apache Kafka ]
                                   /       |        \
        __________________________/        |         \__________________________
       /                                   v                                    \
 [ Microserviço de ]              [ Microserviço de ]                     [ Microserviço de ]
  [ Geolocalização ]                [ Transações ]                         [ IA e Segurança ]
```

1.  **Transporte Bidirecional:** Os aplicativos móveis usam conexões persistentes via WebSockets para enviar atualizações contínuas de coordenadas geográficas (GPS).
2.  **Ingress e Desacoplamento:** O API Gateway recebe estas requisições e as publica imediatamente no cluster do **Apache Kafka**. Isso protege o banco de dados principal de gargalos provocados por gravações constantes de telemetria de GPS.
3.  **Processadores de Eventos (Consumers):** Serviços especializados em segundo plano consomem as mensagens de tópicos específicos para realizar operações pesadas assincronamente (como recalcular rotas, enviar notificações Push ou auditar transações financeiras).

---

### Modelagem de Tópicos do Apache Kafka

Os dados trafegam pelo sistema divididos em quatro tópicos principais de alta performance. Abaixo estão as descrições técnicas e as estruturas de carga útil (payloads) de cada um:

#### 1. `quemfaz.solicitacoes`
Registra o ciclo de vida completo de uma solicitação de serviço doméstica, desde sua criação até sua conclusão ou cancelamento.
*   **Payload do Evento `SOLICITACAO_CRIADA`:**
    ```json
    {
      "eventId": "evt_1720612345678",
      "eventType": "SOLICITACAO_CRIADA",
      "clientId": "u_client_99",
      "clientName": "Carlos Silva",
      "category": "encanador",
      "address": "Av. Paulista, 1000 - Bela Vista",
      "location": { "lat": -23.5612, "lng": -46.6558 },
      "estimatedPrice": 120
    }
    ```
*   **Payload do Evento `SOLICITACAO_ACEITA`:**
    ```json
    {
      "eventId": "evt_1720612349912",
      "eventType": "SOLICITACAO_ACEITA",
      "jobId": "job_301",
      "providerId": "p_provider_02",
      "providerName": "Marcos Encanador",
      "estimatedArrivalMinutes": 6
    }
    ```

#### 2. `quemfaz.rastreamento`
Canal de streaming contínuo de coordenadas de localização dos profissionais em trânsito.
*   **Payload do Evento `LOCALIZACAO_ATUALIZADA`:**
    ```json
    {
      "eventId": "evt_1720612360000",
      "eventType": "LOCALIZACAO_ATUALIZADA",
      "providerId": "p_provider_02",
      "latitude": -23.5598,
      "longitude": -46.6534,
      "speedKmh": 42.5,
      "bearing": 120.4,
      "batteryPercent": 94
    }
    ```

#### 3. `quemfaz.pagamentos`
Garante a consistência final da transação financeira, processando cobranças e descontos de taxas administrativas.
*   **Payload do Evento `PAGAMENTO_PROCESSADO`:**
    ```json
    {
      "eventId": "evt_1720612399999",
      "eventType": "PAGAMENTO_PROCESSADO",
      "jobId": "job_301",
      "clientId": "u_client_99",
      "amount": 120,
      "method": "pix",
      "status": "completed"
    }
    ```

#### 4. `quemfaz.seguranca`
Monitora incidentes críticos, verificações de ficha limpa de prestadores e disputas financeiras complexas.
*   **Payload do Evento `DISPUTA_ABERTA`:**
    ```json
    {
      "eventId": "evt_1720612450000",
      "eventType": "DISPUTA_ABERTA",
      "jobId": "job_301",
      "reason": "Vazamento não cessou inteiramente.",
      "timestamp": "2026-07-10T14:52:10.000Z"
    }
    ```

---

### Android SDK (Serviço de GPS em Kotlin)

Abaixo está o código Kotlin nativo implementado no aplicativo móvel dos parceiros utilizando o **Android SDK** (`FusedLocationProviderClient`) para coletar coordenadas do GPS em background de forma eficiente e transmiti-las ao gateway de eventos via WebSocket/Kafka.

```kotlin
package com.quemfaz.app.services

import android.app.Service
import android.content.Intent
import android.os.IBinder
import android.os.Looper
import com.google.android.gms.location.*
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONObject

/**
 * Serviço Nativo do Android SDK para rastreamento de GPS em background
 * com transmissão reativa para o barramento Kafka do QuemFaz
 */
class ProviderTrackingService : Service() {

    private lateinit var fusedLocationClient: FusedLocationProviderClient
    private lateinit var locationCallback: LocationCallback
    private var webSocket: WebSocket? = null

    override fun onCreate() {
        super.onCreate()
        fusedLocationClient = LocationServices.getFusedLocationProviderClient(this)
        initWebSocket()
        startLocationUpdates()
    }

    private fun initWebSocket() {
        val client = OkHttpClient()
        val request = Request.Builder()
            .url("ws://api.quemfaz.com.br/ws/tracking")
            .build()
        
        webSocket = client.newWebSocket(request, object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: okhttp3.Response) {
                // Conectado com sucesso ao Gateway/BFF do QuemFaz
            }
        })
    }

    private fun startLocationUpdates() {
        // Configurações do GPS usando as melhores práticas de energia do Android SDK
        val locationRequest = LocationRequest.Builder(
            Priority.PRIORITY_HIGH_ACCURACY, 5000 // Intervalo de 5 segundos
        ).build()

        locationCallback = object : LocationCallback() {
            override fun onLocationResult(locationResult: LocationResult) {
                for (location in locationResult.locations) {
                    val payload = JSONObject().apply {
                        put("providerId", "p1")
                        put("latitude", location.latitude)
                        put("longitude", location.longitude)
                        put("speed", location.speed)
                        put("bearing", location.bearing)
                        put("timestamp", System.currentTimeMillis())
                    }
                    // Transmite os dados de telemetria ao Gateway em tempo real
                    webSocket?.send(payload.toString())
                }
            }
        }

        try {
            fusedLocationClient.requestLocationUpdates(
                locationRequest, locationCallback, Looper.getMainLooper()
            )
        } catch (unlikely: SecurityException) {
            // Tratamento caso a permissão ACCESS_FINE_LOCATION tenha sido revogada pelo usuário
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
```

---

### Estrutura do Código & Tecnologias

A aplicação web de simulação foi construída em cima de uma pilha tecnológica moderna e altamente responsiva:

*   **Vite + React (TypeScript):** Componentes tipados e compilação ultra veloz.
*   **Tailwind CSS (v4):** Estilização baseada em utilitários visuais elegantes e totalmente responsiva.
*   **Lucide-React:** Biblioteca unificada de ícones modernos para interfaces.
*   **Motion (Framer Motion):** Transições suaves e animações de radar, mudando abas e renderizando os componentes do simulador com alta fluidez gráfica.
*   **Gemini API Integration:** Conector inteligente no servidor para tomada de decisões administrativas imparciais na mediação de disputas.

#### Estrutura do Projeto:
*   `/src/App.tsx`: Gerenciador principal do sistema. Controla o estado unificado do serviço de reparo ativo e gerencia os toggles de visualização (Simulador Duplo, App Cliente, App Prestador, Painel Admin, Dev Hub).
*   `/src/types.ts`: Definições globais de interfaces de dados TypeScript (como `Job`, `Provider`, `Coupon`, `Message`, etc.).
*   `/src/data.ts`: Dados iniciais simulados para popular categorias de prestadores, contatos iniciais e históricos de transações.
*   `/src/components/ClientApp.tsx`: Interface completa do smartphone do cliente. Contém mapas visuais simulados de rota, fluxo de seleção de categorias e upload de mídias.
*   `/src/components/ProviderApp.tsx`: Interface completa do smartphone do profissional, com chave de ficar online, notificações sonoras de novas ordens, cronômetro de serviço e histórico de ganhos.
*   `/src/components/AdminPanel.tsx`: Painel administrativo com cartões de estatísticas financeiras, área de aprovação documental e o fluxo interativo do Árbitro de IA do Gemini.
*   `/src/components/DeveloperHub.tsx`: Painel de telemetria que captura todos os eventos simulados trafegando em tempo real pelo Apache Kafka e hospeda os códigos-fonte explicativos do Android SDK.
*   `/server.ts`: Servidor Node (Express) que expõe endpoints de saúde e a rota de resolução de disputas integrada ao Gemini de forma segura.

---

## 🚀 Instruções de Inicialização e Desenvolvimento

### Pré-requisitos
Certifique-se de possuir o Node.js instalado (v18 ou superior).

### Instalação de Dependências
Para instalar todas as dependências requeridas no escopo da aplicação, execute:
```bash
npm install
```

### Inicialização em Ambiente de Desenvolvimento
Para iniciar o servidor local com recarregamento automático e suporte completo aos endpoints backend e frontend, utilize:
```bash
npm run dev
```
O servidor será hospedado por padrão na porta **3000** (exigido pela arquitetura de ingress). Abra o seu navegador e acesse: `http://localhost:3000`.

### Compilação de Produção
Para gerar os arquivos otimizados e minificados para deploy:
```bash
npm run build
```
O build estático do React será compilado no diretório `/dist` e o arquivo do servidor backend em `/dist/server.cjs`.

### Executando o Servidor de Produção
Após compilar a aplicação, inicie o ecossistema com o comando:
```bash
npm run start
```
