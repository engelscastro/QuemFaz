import { Router } from "express";
import { Repositories } from "../repositories/interfaces";
import { cleanString, cleanNumber, authenticate, requireRole } from "../middleware";

export function createProvidersRouter(repos: Repositories): Router {
  const router = Router();
  const requireAdmin = [authenticate(repos), requireRole("admin")];

  router.get("/", async (_req, res, next) => {
    try {
      res.json(await repos.providers.list());
    } catch (err) { next(err); }
  });

  router.get("/:id", async (req, res, next) => {
    try {
      const provider = await repos.providers.findById(req.params.id);
      if (!provider) return res.status(404).json({ error: "Prestador não encontrado." });
      res.json(provider);
    } catch (err) { next(err); }
  });

  // Presença online/offline (no produto: via WebSocket + heartbeat)
  router.patch("/:id/presence", async (req, res, next) => {
    try {
      const presence = cleanString(req.body?.presence, 10);
      if (presence !== "online" && presence !== "offline") {
        return res.status(400).json({ error: "presence deve ser 'online' ou 'offline'." });
      }
      const updated = await repos.providers.update(req.params.id, { presence });
      if (!updated) return res.status(404).json({ error: "Prestador não encontrado." });
      res.json(updated);
    } catch (err) { next(err); }
  });

  // Telemetria de localização do dispositivo (GPS real).
  // No produto isso migra para WebSocket (stream contínuo); o contrato é o mesmo.
  router.patch("/:id/location", async (req, res, next) => {
    try {
      const lat = cleanNumber(req.body?.lat, -90, 90);
      const lng = cleanNumber(req.body?.lng, -180, 180);
      if (lat == null || lng == null) {
        return res.status(400).json({ error: "lat (-90..90) e lng (-180..180) são obrigatórios." });
      }
      const updated = await repos.providers.update(req.params.id, { location: { lat, lng } });
      if (!updated) return res.status(404).json({ error: "Prestador não encontrado." });
      res.json({ ok: true, location: updated.location, receivedAt: new Date().toISOString() });
    } catch (err) { next(err); }
  });

  // Aprovação de documentos — decide se o prestador pode receber chamados; exige admin autenticado.
  router.patch("/:id/verification", ...requireAdmin, async (req, res, next) => {
    try {
      const documentsVerified = req.body?.documentsVerified;
      if (typeof documentsVerified !== "boolean") {
        return res.status(400).json({ error: "documentsVerified (boolean) é obrigatório." });
      }
      const updated = await repos.providers.update(req.params.id, { documentsVerified });
      if (!updated) return res.status(404).json({ error: "Prestador não encontrado." });
      res.json(updated);
    } catch (err) { next(err); }
  });

  return router;
}
