import { Router } from "express";
import { Repositories } from "../repositories/interfaces";
import { cleanString, cleanNumber, authenticate, requireRole } from "../middleware";

/**
 * Criar/remover cupons move dinheiro (desconto aplicado a chamados) — por isso exige
 * sessão de admin autenticada (JWT em cookie), não mais um campo autodeclarado no body.
 * Listar e validar cupom continuam públicos (o cliente precisa consultar antes de logar).
 */
export function createCouponsRouter(repos: Repositories): Router {
  const router = Router();
  const requireAdmin = [authenticate(repos), requireRole("admin")];

  router.get("/", async (_req, res, next) => {
    try {
      res.json(await repos.coupons.list());
    } catch (err) { next(err); }
  });

  router.post("/validate", async (req, res, next) => {
    try {
      const code = cleanString(req.body?.code, 30);
      if (!code) return res.status(400).json({ error: "Código obrigatório." });
      const coupon = await repos.coupons.findByCode(code);
      if (!coupon || !coupon.active) return res.status(404).json({ error: "Cupom inválido." });
      res.json(coupon);
    } catch (err) { next(err); }
  });

  router.post("/", ...requireAdmin, async (req, res, next) => {
    try {
      const code = cleanString(req.body?.code, 30);
      const discount = cleanNumber(req.body?.discount, 1, 100000);
      const type = req.body?.type;
      if (!code || discount == null || (type !== "percentage" && type !== "fixed")) {
        return res.status(400).json({ error: "code, discount e type ('percentage'|'fixed') são obrigatórios." });
      }
      if (type === "percentage" && discount > 90) {
        return res.status(400).json({ error: "Desconto percentual máximo: 90%." });
      }
      const coupon = await repos.coupons.create({
        code: code.toUpperCase(),
        discount,
        type,
        active: true,
      });
      res.status(201).json(coupon);
    } catch (err) { next(err); }
  });

  router.delete("/:code", ...requireAdmin, async (req, res, next) => {
    try {
      const removed = await repos.coupons.delete(req.params.code);
      if (!removed) return res.status(404).json({ error: "Cupom não encontrado." });
      res.status(204).end();
    } catch (err) { next(err); }
  });

  return router;
}
