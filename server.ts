import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Gemini Client safely
const apiKey = process.env.GEMINI_API_KEY;
let ai: GoogleGenAI | null = null;

if (apiKey && apiKey !== "MY_GEMINI_API_KEY") {
  try {
    ai = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
    console.log("Gemini API Client initialized successfully.");
  } catch (error) {
    console.error("Failed to initialize Gemini Client:", error);
  }
} else {
  console.log("GEMINI_API_KEY not found or is default placeholder. Fallbacks will be used.");
}

// ---------------------- API ENDPOINTS ----------------------

// 1. Dynamic Service Estimate & Analysis via Gemini
app.post("/api/estimate", async (req, res) => {
  const { category, description } = req.body;

  if (!category || !description) {
    return res.status(400).json({ error: "Categoria e descrição são obrigatórias." });
  }

  // Fallback estimates if Gemini is not initialized
  const defaultEstimates: Record<string, { min: number; max: number; items: string[] }> = {
    encanador: { min: 120, max: 280, items: ["Visita técnica", "Mão de obra", "Ajuste de vazamentos básicos", "Garantia de 90 dias"] },
    eletricista: { min: 150, max: 350, items: ["Diagnóstico do circuito", "Troca de fiação com defeito", "Instalação de disjuntores", "Teste de carga"] },
    pintor: { min: 200, max: 600, items: ["Preparação de superfícies", "Aplicação de massa corrida", "Duas demãos de tinta", "Isolamento de rodapés"] },
    marceneiro: { min: 180, max: 450, items: ["Ajuste de dobradiças e corrediças", "Reparo em MDF/Madeira maciça", "Colagem de fitas de borda", "Regulagem de portas"] },
    servicos_gerais: { min: 90, max: 200, items: ["Limpeza pós-obra ou geral", "Pequenas instalações (suportes, quadros)", "Organização de espaços", "Descarte correto de resíduos"] },
    mudanca_frete: { min: 150, max: 600, items: ["Transporte seguro", "Ajudantes para carga e descarga", "Embalagem protetora", "Descarregamento no destino"] },
    pedreiro: { min: 180, max: 500, items: ["Visita técnica diagnóstica", "Preparação de argamassa/cimento", "Nivelamento de superfícies", "Alvenaria ou reparos estruturais"] },
    dedetizacao: { min: 130, max: 380, items: ["Identificação de pragas", "Aplicação de spray/gel inseticida", "Barreira química de proteção", "Recomendações pós-serviço e garantia"] }
  };

  if (!ai) {
    const fallback = defaultEstimates[category] || defaultEstimates.servicos_gerais;
    return res.json({
      minPrice: fallback.min,
      maxPrice: fallback.max,
      recommendedTasks: fallback.items,
      analysis: `Estimativa automática gerada localmente. O profissional irá avaliar o local para confirmar os detalhes do serviço de ${category}.`
    });
  }

  try {
    const prompt = `Analise a solicitação de serviço doméstico a seguir:
Categoria: ${category}
Descrição do Cliente: "${description}"

Gere uma estimativa financeira realista para o mercado brasileiro em Reais (R$), considerando o preço médio cobrado por profissionais autônomos.
Determine um preço mínimo (minPrice), preço máximo (maxPrice), e uma lista com até 4 tarefas recomendadas para este serviço.
Além disso, forneça uma análise curta (analysis) justificando a estimativa.

Forneça a resposta estritamente no formato JSON estruturado.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            minPrice: { type: Type.INTEGER, description: "Preço mínimo estimado em Reais (R$)" },
            maxPrice: { type: Type.INTEGER, description: "Preço máximo estimado em Reais (R$)" },
            recommendedTasks: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "Lista de até 4 sub-tarefas recomendadas para resolver este problema"
            },
            analysis: { type: Type.STRING, description: "Curta explicação do porquê deste valor (máximo 150 caracteres)" }
          },
          required: ["minPrice", "maxPrice", "recommendedTasks", "analysis"]
        }
      }
    });

    const result = JSON.parse(response.text?.trim() || "{}");
    res.json(result);
  } catch (error) {
    console.error("Erro na estimativa do Gemini:", error);
    const fallback = defaultEstimates[category] || defaultEstimates.servicos_gerais;
    res.json({
      minPrice: fallback.min,
      maxPrice: fallback.max,
      recommendedTasks: fallback.items,
      analysis: "Erro ao consultar IA. Estimativa padrão fornecida com sucesso."
    });
  }
});

// 2. AI Chat Responder simulating a real Service Provider in Portuguese
app.post("/api/chat-provider", async (req, res) => {
  const { category, jobDescription, providerName, chatHistory, newMessage } = req.body;

  if (!newMessage) {
    return res.status(400).json({ error: "Mensagem obrigatória." });
  }

  const defaultReplies = [
    "Olá! Entendido, já estou a caminho para resolver isso para você.",
    "Perfeito. Tem alguma ferramenta ou material que já comprou, ou prefere que eu leve?",
    "Certo! Estou levando meu kit básico de ferramentas. Chego em breve.",
    "Sem problemas, isso é bem comum de resolver. Vou dar uma olhada assim que chegar!"
  ];

  if (!ai) {
    const randomReply = defaultReplies[Math.floor(Math.random() * defaultReplies.length)];
    return res.json({ response: randomReply });
  }

  try {
    const historyText = chatHistory
      ?.map((msg: any) => `${msg.sender === 'client' ? 'Cliente' : 'Prestador'}: ${msg.text}`)
      ?.join("\n") || "";

    const prompt = `Você é um prestador de serviço profissional de ${category} chamado ${providerName}.
O cliente te contratou para o seguinte problema: "${jobDescription}"

Aqui está o histórico de mensagens até agora:
${historyText}

O cliente acabou de enviar: "${newMessage}"

Responda como o prestador ${providerName}, em português brasileiro. Seja profissional, prestativo, educado e focado em resolver o problema do cliente. Mantenha a resposta curta (máximo 2 frases), como se estivesse digitando no WhatsApp a caminho do serviço. Não invente saudações repetitivas se já estiver conversando.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        temperature: 0.7,
      }
    });

    const reply = response.text?.trim() || "Ok, entendido! Já estou providenciando.";
    res.json({ response: reply });
  } catch (error) {
    console.error("Erro no chat do Gemini:", error);
    res.json({ response: "Certo, já estou a caminho! Qualquer dúvida me avise." });
  }
});

// 3. Provider Security Background Check simulator using AI
app.post("/api/background-check", async (req, res) => {
  const { providerName, documentType } = req.body;

  if (!providerName) {
    return res.status(400).json({ error: "Nome do prestador obrigatório." });
  }

  if (!ai) {
    return res.json({
      status: "verified",
      report: `Certidão negativa de antecedentes criminais verificada no Tribunal de Justiça. CPF ativo e regular na Receita Federal. Identidade biométrica compatível com os documentos fornecidos por ${providerName}.`
    });
  }

  try {
    const prompt = `Gere uma resposta de análise de segurança criminal e de documentos (background check) para um prestador de serviços gerais fictício chamado "${providerName}".
Determine se o status é "verified" (aprovado) ou "failed" (reprovado - por exemplo, CPF irregular ou pendências graves - use isso apenas em 10% dos casos de forma realista para demonstrar o sistema).
Forneça um relatório (report) detalhado descrevendo quais bancos de dados foram consultados (Receita Federal, Polícia Federal, Tribunais de Justiça do Estado) e o resultado da validação biométrica facial do documento de identidade (${documentType || 'RG'}).

Forneça a resposta estritamente no formato JSON estruturado.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            status: { type: Type.STRING, description: "Deve ser 'verified' ou 'failed'" },
            report: { type: Type.STRING, description: "Relatório de checagem técnica e criminal em português (máximo 250 caracteres)" }
          },
          required: ["status", "report"]
        }
      }
    });

    const result = JSON.parse(response.text?.trim() || "{}");
    res.json(result);
  } catch (error) {
    console.error("Erro no background check do Gemini:", error);
    res.json({
      status: "verified",
      report: `Certidão negativa criminal emitida com sucesso para ${providerName}. Nenhuma pendência encontrada nos registros do Tribunal de Justiça.`
    });
  }
});

// 4. Admin Dispute AI Arbitrator
app.post("/api/dispute-resolution", async (req, res) => {
  const { jobDescription, chatHistory, disputeReason, clientClaim, providerClaim } = req.body;

  if (!disputeReason) {
    return res.status(400).json({ error: "Motivo da disputa obrigatório." });
  }

  if (!ai) {
    return res.json({
      suggestedAction: "refund_split",
      justification: "Como não foi possível comprovar falha total, sugere-se a divisão do valor: reembolso de 50% ao cliente e repasse de 50% ao prestador pelas horas trabalhadas.",
      refundPercent: 50,
      payoutPercent: 50
    });
  }

  try {
    const historyText = chatHistory
      ?.map((msg: any) => `${msg.sender === 'client' ? 'Cliente' : 'Prestador'}: ${msg.text}`)
      ?.join("\n") || "";

    const prompt = `Você é o mediador inteligente da plataforma ServiCasa.
Sua tarefa é analisar uma disputa entre um Cliente e um Prestador de Serviços.

Detalhes do Serviço: "${jobDescription}"
Motivo da Disputa aberto pelo cliente: "${disputeReason}"
Argumento do Cliente: "${clientClaim || 'Não detalhado'}"
Argumento do Prestador: "${providerClaim || 'Não detalhado'}"

Histórico do chat de negociação:
${historyText}

Determine a melhor ação administrativa recomendada ("refund_full" para reembolso de 100% ao cliente, "refund_split" para reembolso parcial de 50%, ou "release_full" para liberação de 100% ao prestador).
Forneça uma justificativa técnica e equilibrada (justification) em português, e os percentuais exatos sugeridos para devolução ao cliente (refundPercent) e liberação ao prestador (payoutPercent).

Forneça a resposta estritamente no formato JSON estruturado.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            suggestedAction: { type: Type.STRING, description: "Pode ser: refund_full, refund_split ou release_full" },
            justification: { type: Type.STRING, description: "Justificativa da decisão arbitrária em português (máximo 200 caracteres)" },
            refundPercent: { type: Type.INTEGER, description: "Porcentagem do valor a ser devolvida ao cliente (0-100)" },
            payoutPercent: { type: Type.INTEGER, description: "Porcentagem do valor a ser paga ao prestador (0-100)" }
          },
          required: ["suggestedAction", "justification", "refundPercent", "payoutPercent"]
        }
      }
    });

    const result = JSON.parse(response.text?.trim() || "{}");
    res.json(result);
  } catch (error) {
    console.error("Erro na disputa do Gemini:", error);
    res.json({
      suggestedAction: "refund_split",
      justification: "Análise padrão sugerida: Reembolso parcial de 50% devido à inconclusão dos fatos relatados pelas partes.",
      refundPercent: 50,
      payoutPercent: 50
    });
  }
});


// ----------------- VITE DEVELOPMENT / PRODUCTION MIDDLEWARE -----------------

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
