import { JobStatus } from "./types";

/**
 * Máquina de estados do chamado — a regra de negócio central da plataforma.
 * Hoje essas transições aconteciam soltas no front; aqui elas são a única
 * forma de mudar o status de um job, cada uma com o papel autorizado.
 */

export type JobAction =
  | "accept"      // prestador aceita o chamado
  | "arrive"      // prestador chegou ao local
  | "start"       // prestador inicia o serviço (cronômetro)
  | "complete"    // prestador finaliza (pode ajustar preço final)
  | "pay"         // cliente paga
  | "dispute"     // cliente abre disputa
  | "resolve"     // admin resolve a disputa
  | "cancel";     // cliente cancela (antes do início)

interface TransitionRule {
  from: JobStatus[];
  to: JobStatus;
  allowedRole: "client" | "provider" | "admin";
}

export const TRANSITIONS: Record<JobAction, TransitionRule> = {
  accept:   { from: ["searching"],              to: "accepted",    allowedRole: "provider" },
  arrive:   { from: ["accepted"],               to: "arrived",     allowedRole: "provider" },
  start:    { from: ["arrived"],                to: "in_progress", allowedRole: "provider" },
  complete: { from: ["in_progress"],            to: "completed",   allowedRole: "provider" },
  pay:      { from: ["completed"],              to: "paid",        allowedRole: "client" },
  dispute:  { from: ["completed", "paid"],      to: "disputed",    allowedRole: "client" },
  resolve:  { from: ["disputed"],               to: "resolved",    allowedRole: "admin" },
  cancel:   { from: ["searching", "accepted"],  to: "cancelled",   allowedRole: "client" },
};

export interface TransitionCheck {
  ok: boolean;
  error?: string;
  nextStatus?: JobStatus;
}

export function checkTransition(
  action: JobAction,
  currentStatus: JobStatus,
  actorRole: "client" | "provider" | "admin"
): TransitionCheck {
  const rule = TRANSITIONS[action];
  if (!rule) return { ok: false, error: "Ação desconhecida." };

  if (!rule.from.includes(currentStatus)) {
    return {
      ok: false,
      error: `Transição inválida: não é possível '${action}' a partir de '${currentStatus}'.`,
    };
  }
  // Admin pode executar qualquer transição (suporte/operação)
  if (actorRole !== "admin" && actorRole !== rule.allowedRole) {
    return { ok: false, error: `Apenas o papel '${rule.allowedRole}' pode executar '${action}'.` };
  }
  return { ok: true, nextStatus: rule.to };
}
