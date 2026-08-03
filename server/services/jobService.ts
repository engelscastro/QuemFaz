import { randomUUID } from "crypto";
import { Repositories } from "../repositories/interfaces";
import { JobRecord, ServiceCategory, GeoPoint } from "../domain/types";
import { JobAction, checkTransition } from "../domain/stateMachine";
import { Actor } from "../middleware";

/**
 * Serviço do ciclo de vida do chamado. Toda mudança de estado passa por aqui,
 * validada pela máquina de estados — o front nunca decide status sozinho.
 */

export class JobServiceError extends Error {
  constructor(message: string, public httpStatus = 400) {
    super(message);
  }
}

interface CreateJobInput {
  clientId: string;
  clientName: string;
  category: ServiceCategory;
  description: string;
  address: string;
  location: GeoPoint | null;
  estimatedPrice: number;
  commissionPercent: number;
  couponCode?: string | null;
  scheduledFor?: string | null;
}

export function createJobService(repos: Repositories) {
  return {
    async createJob(input: CreateJobInput): Promise<JobRecord> {
      let price = input.estimatedPrice;

      if (input.couponCode) {
        const coupon = await repos.coupons.findByCode(input.couponCode);
        if (!coupon || !coupon.active) throw new JobServiceError("Cupom inválido.");
        const discount = coupon.type === "percentage"
          ? Math.round(price * (coupon.discount / 100))
          : coupon.discount;
        price = Math.max(price - discount, 50);
      }

      const now = new Date().toISOString();
      const job: JobRecord = {
        id: `job_${randomUUID()}`,
        clientId: input.clientId,
        clientName: input.clientName,
        providerId: null,
        category: input.category,
        status: "searching",
        description: input.description,
        address: input.address,
        location: input.location,
        estimatedPrice: price,
        finalPrice: null,
        commissionPercent: input.commissionPercent,
        paymentMethod: null,
        disputeReason: null,
        refundPercent: null,
        scheduledFor: input.scheduledFor ?? null,
        createdAt: now,
        updatedAt: now,
        startedAt: null,
        finishedAt: null,
      };
      return repos.jobs.create(job);
    },

    /** Candidatos ao chamado (matching). Com PostGIS, filtrar por raio a partir do job. */
    async findCandidates(category: ServiceCategory) {
      return repos.providers.findAvailableByCategory(category);
    },

    async transition(
      jobId: string,
      action: JobAction,
      actor: Actor,
      payload: { finalPrice?: number; paymentMethod?: "pix" | "card" | "cash"; disputeReason?: string; refundPercent?: number } = {}
    ): Promise<JobRecord> {
      const job = await repos.jobs.findById(jobId);
      if (!job) throw new JobServiceError("Chamado não encontrado.", 404);

      const check = checkTransition(action, job.status, actor.role);
      if (!check.ok || !check.nextStatus) throw new JobServiceError(check.error || "Transição inválida.", 409);

      // Autorização de posse: só o cliente dono / prestador atribuído mexem no job
      if (actor.role === "client" && job.clientId !== actor.id) {
        throw new JobServiceError("Este chamado pertence a outro cliente.", 403);
      }
      if (actor.role === "provider" && action !== "accept" && job.providerId !== actor.id) {
        throw new JobServiceError("Este chamado está atribuído a outro prestador.", 403);
      }

      const patch: Partial<JobRecord> = { status: check.nextStatus };

      switch (action) {
        case "accept": {
          const provider = await repos.providers.findById(actor.id);
          if (!provider) throw new JobServiceError("Prestador não encontrado.", 404);
          if (!provider.documentsVerified) throw new JobServiceError("Prestador ainda não verificado.", 403);
          // Nota: o filtro por categoria é responsabilidade da camada de matching
          // (quem recebe a oferta), não um bloqueio no aceite — profissionais
          // multiespecialidade são comuns no mercado de serviços gerais.
          patch.providerId = actor.id;
          break;
        }
        case "start":
          patch.startedAt = new Date().toISOString();
          break;
        case "complete": {
          if (payload.finalPrice != null) {
            if (payload.finalPrice < 20 || payload.finalPrice > 50000) {
              throw new JobServiceError("Preço final fora da faixa permitida.");
            }
            patch.finalPrice = Math.round(payload.finalPrice);
          } else {
            patch.finalPrice = job.estimatedPrice;
          }
          patch.finishedAt = new Date().toISOString();
          break;
        }
        case "pay": {
          const method = payload.paymentMethod;
          if (method !== "pix" && method !== "card" && method !== "cash") {
            throw new JobServiceError("Método de pagamento inválido.");
          }
          patch.paymentMethod = method;
          break;
        }
        case "dispute": {
          if (!payload.disputeReason) throw new JobServiceError("Motivo da disputa é obrigatório.");
          patch.disputeReason = payload.disputeReason.slice(0, 500);
          break;
        }
        case "resolve": {
          const refund = payload.refundPercent;
          if (refund == null || refund < 0 || refund > 100) {
            throw new JobServiceError("refundPercent (0-100) é obrigatório para resolver a disputa.");
          }
          patch.refundPercent = Math.round(refund);
          break;
        }
      }

      const updated = await repos.jobs.update(jobId, patch);
      if (!updated) throw new JobServiceError("Falha ao atualizar o chamado.", 500);

      // Efeito colateral: prestador conclui -> incrementa contador de serviços
      if (action === "pay" && updated.providerId) {
        const provider = await repos.providers.findById(updated.providerId);
        if (provider) {
          await repos.providers.update(provider.id, { jobsCount: provider.jobsCount + 1 });
        }
      }

      return updated;
    },
  };
}

export type JobService = ReturnType<typeof createJobService>;
