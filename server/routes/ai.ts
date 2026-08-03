import { Router, Request, Response } from "express";
import { GoogleGenAI, Type } from "@google/genai";
import { config } from "../config";
import { cleanString } from "../middleware";
import { SERVICE_CATEGORIES } from "../domain/types";

/**
 * Endpoints de IA.
 * - estimate: sugestão de faixa de preço (baixo risco; valor final é acordado entre as partes)
 * - dispute-resolution: SUGESTÃO de mediação — a decisão final é sempre do operador humano
 * - background-check: SIMULAÇÃO determinística (sem IA) — em produção, provedor real de KYC
 * - chat-provider: somente modo demo — em produção o chat é entre pessoas reais
 */

interface ChatMessageInput { sender: string; text: string; }

/** Timeout duro para chamadas de IA: se a API externa travar, caímos no fallback. */
const AI_TIMEOUT_MS = 12_000;

function withTimeout<T>(promise: Promise<T>, ms = AI_TIMEOUT_MS): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`Timeout de ${ms}ms na chamada de IA`)), ms).unref()
    ),
  ]);
}

function cleanChatHistory(value: unknown, maxMessages = 20, maxLen = 500): ChatMessageInput[] {
  if (!Array.isArray(value)) return [];
  return value
    .slice(-maxMessages)
    .filter((m): m is Record<string, unknown> => !!m && typeof m === "object")
    .map((m) => ({
      sender: m.sender === "client" ? "client" : "provider",
      text: typeof m.text === "string" ? m.text.slice(0, maxLen) : ""
    }))
    .filter((m) => m.text.length > 0);
}

export function createAiRouter(): Router {
  const router = Router();

  let ai: GoogleGenAI | null = null;
  if (config.geminiApiKey) {
    try {
      ai = new GoogleGenAI({ apiKey: config.geminiApiKey });
      console.log("Gemini API Client inicializado.");
    } catch (error) {
      console.error("Falha ao inicializar o cliente Gemini:", error);
    }
  } else {
    console.log("GEMINI_API_KEY ausente. Endpoints de IA usarão respostas padrão (fallback).");
  }

  router.get("/status", (_req, res) => res.json({ aiEnabled: !!ai }));

  // 1. Estimativa de preço
  router.post("/estimate", async (req: Request, res: Response) => {
    const category = cleanString(req.body?.category, 40);
    const description = cleanString(req.body?.description, 1000);

    if (!category || !description) {
      return res.status(400).json({ error: "Categoria e descrição são obrigatórias." });
    }
    if (!SERVICE_CATEGORIES.includes(category as (typeof SERVICE_CATEGORIES)[number])) {
      return res.status(400).json({ error: "Categoria inválida." });
    }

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
    const fallback = defaultEstimates[category] || defaultEstimates.servicos_gerais;

    if (!ai) {
      return res.json({
        minPrice: fallback.min,
        maxPrice: fallback.max,
        recommendedTasks: fallback.items,
        analysis: `Estimativa gerada automaticamente. O profissional confirmará o valor após avaliar o serviço de ${category}.`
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

      const response = await withTimeout(ai.models.generateContent({
        model: config.geminiModel,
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
      }));

      const parsed = JSON.parse(response.text?.trim() || "{}");
      const minPrice = Number(parsed.minPrice);
      const maxPrice = Number(parsed.maxPrice);
      if (!Number.isFinite(minPrice) || !Number.isFinite(maxPrice) || minPrice < 20 || maxPrice > 20000 || minPrice > maxPrice) {
        throw new Error("Estimativa fora da faixa plausível");
      }

      res.json({
        minPrice: Math.round(minPrice),
        maxPrice: Math.round(maxPrice),
        recommendedTasks: Array.isArray(parsed.recommendedTasks) ? parsed.recommendedTasks.slice(0, 4).map(String) : fallback.items,
        analysis: String(parsed.analysis || "").slice(0, 300)
      });
    } catch (error) {
      console.error("Erro na estimativa (IA):", error);
      res.json({
        minPrice: fallback.min,
        maxPrice: fallback.max,
        recommendedTasks: fallback.items,
        analysis: "Estimativa padrão da categoria. O profissional confirmará o valor no local."
      });
    }
  });

  // 2. Chat simulado do prestador (MODO DEMO)
  router.post("/chat-provider", async (req: Request, res: Response) => {
    const newMessage = cleanString(req.body?.newMessage, 500);
    if (!newMessage) {
      return res.status(400).json({ error: "Mensagem obrigatória (máx. 500 caracteres)." });
    }

    const category = cleanString(req.body?.category, 40) || "servicos_gerais";
    const jobDescription = cleanString(req.body?.jobDescription, 1000) || "";
    const providerName = cleanString(req.body?.providerName, 80) || "Profissional";
    const chatHistory = cleanChatHistory(req.body?.chatHistory);

    const defaultReplies = [
      "Olá! Entendido, já estou a caminho para resolver isso para você.",
      "Perfeito. Tem alguma ferramenta ou material que já comprou, ou prefere que eu leve?",
      "Certo! Estou levando meu kit básico de ferramentas. Chego em breve.",
      "Sem problemas, isso é bem comum de resolver. Vou dar uma olhada assim que chegar!"
    ];

    if (!ai) {
      return res.json({ response: defaultReplies[Math.floor(Math.random() * defaultReplies.length)] });
    }

    try {
      const historyText = chatHistory
        .map((msg) => `${msg.sender === "client" ? "Cliente" : "Prestador"}: ${msg.text}`)
        .join("\n");

      const prompt = `Você é um prestador de serviço profissional de ${category} chamado ${providerName}.
O cliente te contratou para o seguinte problema: "${jobDescription}"

Aqui está o histórico de mensagens até agora:
${historyText}

O cliente acabou de enviar: "${newMessage}"

Responda como o prestador ${providerName}, em português brasileiro. Seja profissional, prestativo, educado e focado em resolver o problema do cliente. Mantenha a resposta curta (máximo 2 frases), como se estivesse digitando no WhatsApp a caminho do serviço. Não invente saudações repetitivas se já estiver conversando.`;

      const response = await withTimeout(ai.models.generateContent({
        model: config.geminiModel,
        contents: prompt,
        config: { temperature: 0.7 }
      }));

      const reply = response.text?.trim().slice(0, 600) || "Ok, entendido! Já estou providenciando.";
      res.json({ response: reply });
    } catch (error) {
      console.error("Erro no chat (IA):", error);
      res.json({ response: "Certo, já estou a caminho! Qualquer dúvida me avise." });
    }
  });

  // 3. Verificação de antecedentes — SIMULAÇÃO (sem IA; produção = provedor de KYC)
  router.post("/background-check", (req: Request, res: Response) => {
    const providerName = cleanString(req.body?.providerName, 120);
    if (!providerName) {
      return res.status(400).json({ error: "Nome do prestador obrigatório." });
    }
    const documentType = cleanString(req.body?.documentType, 20) || "RG";

    res.json({
      simulated: true,
      status: "verified",
      report: `[SIMULAÇÃO] Fluxo de verificação executado para ${providerName} (${documentType}): consulta de CPF, certidões criminais estaduais/federais e biometria facial. Em produção, esta checagem é feita por um provedor certificado de KYC.`
    });
  });

  // 4. Árbitro de disputas (sugestão — decisão final é humana)
  router.post("/dispute-resolution", async (req: Request, res: Response) => {
    const disputeReason = cleanString(req.body?.disputeReason, 500);
    if (!disputeReason) {
      return res.status(400).json({ error: "Motivo da disputa obrigatório." });
    }

    const jobDescription = cleanString(req.body?.jobDescription, 1000) || "";
    const clientClaim = cleanString(req.body?.clientClaim, 1000) || "Não detalhado";
    const providerClaim = cleanString(req.body?.providerClaim, 1000) || "Não detalhado";
    const chatHistory = cleanChatHistory(req.body?.chatHistory, 40);

    const fallbackDecision = {
      suggestedAction: "refund_split",
      justification: "Sem elementos conclusivos de ambas as partes, sugere-se divisão: reembolso de 50% ao cliente e repasse de 50% ao prestador pelas horas trabalhadas.",
      refundPercent: 50,
      payoutPercent: 50
    };

    if (!ai) return res.json(fallbackDecision);

    try {
      const historyText = chatHistory
        .map((msg) => `${msg.sender === "client" ? "Cliente" : "Prestador"}: ${msg.text}`)
        .join("\n");

      const prompt = `Você é o mediador inteligente da plataforma QuemFaz.
Sua tarefa é analisar uma disputa entre um Cliente e um Prestador de Serviços.

Detalhes do Serviço: "${jobDescription}"
Motivo da Disputa aberto pelo cliente: "${disputeReason}"
Argumento do Cliente: "${clientClaim}"
Argumento do Prestador: "${providerClaim}"

Histórico do chat de negociação:
${historyText}

Determine a melhor ação administrativa recomendada ("refund_full" para reembolso de 100% ao cliente, "refund_split" para reembolso parcial de 50%, ou "release_full" para liberação de 100% ao prestador).
Forneça uma justificativa técnica e equilibrada (justification) em português, e os percentuais exatos sugeridos para devolução ao cliente (refundPercent) e liberação ao prestador (payoutPercent).

Forneça a resposta estritamente no formato JSON estruturado.`;

      const response = await withTimeout(ai.models.generateContent({
        model: config.geminiModel,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggestedAction: { type: Type.STRING, description: "Pode ser: refund_full, refund_split ou release_full" },
              justification: { type: Type.STRING, description: "Justificativa da decisão em português (máximo 200 caracteres)" },
              refundPercent: { type: Type.INTEGER, description: "Porcentagem do valor a ser devolvida ao cliente (0-100)" },
              payoutPercent: { type: Type.INTEGER, description: "Porcentagem do valor a ser paga ao prestador (0-100)" }
            },
            required: ["suggestedAction", "justification", "refundPercent", "payoutPercent"]
          }
        }
      }));

      const parsed = JSON.parse(response.text?.trim() || "{}");
      const refundPercent = Math.max(0, Math.min(100, Math.round(Number(parsed.refundPercent))));
      const payoutPercent = Math.max(0, Math.min(100, Math.round(Number(parsed.payoutPercent))));
      if (!Number.isFinite(refundPercent) || !Number.isFinite(payoutPercent) || refundPercent + payoutPercent !== 100) {
        throw new Error("Percentuais inconsistentes retornados pela IA");
      }
      const validActions = ["refund_full", "refund_split", "release_full"];
      const suggestedAction = validActions.includes(parsed.suggestedAction) ? parsed.suggestedAction : "refund_split";

      res.json({
        suggestedAction,
        justification: String(parsed.justification || "").slice(0, 400),
        refundPercent,
        payoutPercent
      });
    } catch (error) {
      console.error("Erro na arbitragem (IA):", error);
      res.json(fallbackDecision);
    }
  });

  return router;
}
