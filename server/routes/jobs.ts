import { Router, Request, Response, NextFunction } from "express";
import { Repositories } from "../repositories/interfaces";
import { createJobService, JobServiceError } from "../services/jobService";
import { SERVICE_CATEGORIES, ServiceCategory, JOB_STATUSES, JobStatus, JobRecord } from "../domain/types";
import { JobAction } from "../domain/stateMachine";
import { cleanString, cleanNumber, actorFromBody, authenticate, requireRole } from "../middleware";

/**
 * API do ciclo de vida do chamado.
 * Pré-auth (Fase 1): o ator vem de actorId/actorRole no body.
 * Com JWT, esses campos saem do body e passam a vir do token.
 */

export function createJobsRouter(repos: Repositories): Router {
  const router = Router();
  const service = createJobService(repos);

  router.use(actorFromBody);

  /** Enriquece o job com o nome do prestador para exibição no front. */
  const present = async (job: JobRecord) => {
    let providerName: string | null = null;
    if (job.providerId) {
      providerName = (await repos.providers.findById(job.providerId))?.name ?? null;
    }
    return { ...job, providerName };
  };
  const presentAll = (jobs: JobRecord[]) => Promise.all(jobs.map(present));

  const handleError = (err: unknown, res: Response, next: NextFunction) => {
    if (err instanceof JobServiceError) {
      return res.status(err.httpStatus).json({ error: err.message });
    }
    next(err);
  };

  // Criar chamado
  router.post("/", async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.actor || req.actor.role !== "client") {
        return res.status(401).json({ error: "Informe actorId e actorRole 'client'." });
      }
      const category = cleanString(req.body?.category, 40);
      const description = cleanString(req.body?.description, 1000);
      const address = cleanString(req.body?.address, 300);
      if (!category || !SERVICE_CATEGORIES.includes(category as ServiceCategory)) {
        return res.status(400).json({ error: "Categoria inválida." });
      }
      if (!description || !address) {
        return res.status(400).json({ error: "Descrição e endereço são obrigatórios." });
      }
      const estimatedPrice = cleanNumber(req.body?.estimatedPrice, 20, 50000) ?? 150;
      const commissionPercent = cleanNumber(req.body?.commissionPercent, 5, 30) ?? 15;
      const lat = cleanNumber(req.body?.location?.lat, -90, 90);
      const lng = cleanNumber(req.body?.location?.lng, -180, 180);
      const couponCode = cleanString(req.body?.couponCode, 30);
      const clientName = cleanString(req.body?.clientName, 80) ?? "Cliente";

      // Agendamento opcional: precisa ser data válida e futura
      let scheduledFor: string | null = null;
      const scheduledRaw = cleanString(req.body?.scheduledFor, 40);
      if (scheduledRaw) {
        const when = new Date(scheduledRaw);
        if (Number.isNaN(when.getTime())) {
          return res.status(400).json({ error: "scheduledFor inválido (use ISO 8601)." });
        }
        if (when.getTime() < Date.now() - 60_000) {
          return res.status(400).json({ error: "O agendamento precisa ser no futuro." });
        }
        scheduledFor = when.toISOString();
      }

      const job = await service.createJob({
        clientId: req.actor.id,
        clientName,
        category: category as ServiceCategory,
        description,
        address,
        location: lat != null && lng != null ? { lat, lng } : null,
        estimatedPrice,
        commissionPercent,
        couponCode,
        scheduledFor,
      });

      // Matching: quem está online e verificado nessa categoria
      const candidates = await service.findCandidates(job.category);
      res.status(201).json({
        job: await present(job),
        candidates: candidates.map(c => ({ id: c.id, name: c.name, rating: c.rating })),
      });
    } catch (err) {
      handleError(err, res, next);
    }
  });

  // Consultar chamado / listar por cliente, prestador ou status
  router.get("/:id", async (req, res, next) => {
    try {
      const job = await repos.jobs.findById(req.params.id);
      if (!job) return res.status(404).json({ error: "Chamado não encontrado." });
      res.json(await present(job));
    } catch (err) { next(err); }
  });

  router.get("/", async (req, res, next) => {
    try {
      const clientId = cleanString(req.query.clientId, 60);
      const providerId = cleanString(req.query.providerId, 60);
      const status = cleanString(req.query.status, 20);
      const category = cleanString(req.query.category, 40);

      if (clientId) return res.json(await presentAll(await repos.jobs.listByClient(clientId)));
      if (providerId) return res.json(await presentAll(await repos.jobs.listByProvider(providerId)));
      if (status) {
        if (!JOB_STATUSES.includes(status as JobStatus)) {
          return res.status(400).json({ error: "Status inválido." });
        }
        let jobs = await repos.jobs.listByStatus(status as JobStatus, 20);
        if (category) jobs = jobs.filter(j => j.category === category);
        return res.json(await presentAll(jobs));
      }
      res.status(400).json({ error: "Informe clientId, providerId ou status." });
    } catch (err) { next(err); }
  });

  // Transições da máquina de estados — um endpoint por ação.
  // "resolve" (arbitragem de disputa: define reembolso/repasse) é a única ação restrita a
  // admin na máquina de estados — por isso exige sessão real de admin (JWT), não apenas o
  // ator autodeclarado no body, que continua servindo accept/arrive/start/... no modo protótipo.
  const actions: JobAction[] = ["accept", "arrive", "start", "complete", "pay", "dispute", "resolve", "cancel"];
  for (const action of actions) {
    const guards = action === "resolve" ? [authenticate(repos), requireRole("admin")] : [];
    router.post(`/:id/${action}`, ...guards, async (req: Request, res: Response, next: NextFunction) => {
      try {
        if (!req.actor) {
          return res.status(401).json({ error: "Informe actorId e actorRole." });
        }
        const job = await service.transition(req.params.id, action, req.actor, {
          finalPrice: cleanNumber(req.body?.finalPrice, 20, 50000) ?? undefined,
          paymentMethod: req.body?.paymentMethod,
          disputeReason: cleanString(req.body?.disputeReason, 500) ?? undefined,
          refundPercent: cleanNumber(req.body?.refundPercent, 0, 100) ?? undefined,
        });
        res.json(await present(job));
      } catch (err) {
        handleError(err, res, next);
      }
    });
  }

  // Chat persistido do chamado
  router.get("/:id/messages", async (req, res, next) => {
    try {
      res.json(await repos.messages.listByJob(req.params.id));
    } catch (err) { next(err); }
  });

  router.post("/:id/messages", async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.actor) return res.status(401).json({ error: "Informe actorId e actorRole." });
      const text = cleanString(req.body?.text, 500);
      if (!text) return res.status(400).json({ error: "Texto obrigatório (máx. 500 caracteres)." });
      const job = await repos.jobs.findById(req.params.id);
      if (!job) return res.status(404).json({ error: "Chamado não encontrado." });

      const message = await repos.messages.append({
        id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        jobId: job.id,
        sender: req.actor.role === "provider" ? "provider" : "client",
        text,
        createdAt: new Date().toISOString(),
      });
      res.status(201).json(message);
    } catch (err) { next(err); }
  });

  return router;
}
