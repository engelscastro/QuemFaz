import { Router, Request, Response } from "express";
import { cleanNumber, cleanString } from "../middleware";

/**
 * Roteamento (melhor caminho) entre dois pontos — usado para levar o Prestador até o
 * endereço do Cliente. Usa o servidor de demonstração público do OSRM (Open Source Routing
 * Machine), gratuito e sem chave de API.
 *
 * Feito no servidor (não direto do navegador), pelo mesmo motivo da geocodificação reversa:
 * controla o User-Agent e evita liberar mais um domínio de terceiro no CSP do navegador.
 *
 * Aviso: o servidor demo do OSRM (router.project-osrm.org) é público, compartilhado e não tem
 * garantia de disponibilidade — adequado para protótipo/demonstração. Em produção, o recomendado
 * é hospedar uma instância própria do OSRM (ou usar um provedor pago como Mapbox/Google/HERE),
 * já documentado como próximo passo no roadmap.
 */

const VALID_PROFILES = ["driving", "walking", "cycling"] as const;
type Profile = (typeof VALID_PROFILES)[number];

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms).unref()),
  ]);
}

export function createRoutingRouter(): Router {
  const router = Router();

  router.get("/route", async (req: Request, res: Response) => {
    const fromLat = cleanNumber(req.query.fromLat, -90, 90);
    const fromLng = cleanNumber(req.query.fromLng, -180, 180);
    const toLat = cleanNumber(req.query.toLat, -90, 90);
    const toLng = cleanNumber(req.query.toLng, -180, 180);
    const profileRaw = cleanString(req.query.profile, 10) || "driving";
    const profile = (VALID_PROFILES as readonly string[]).includes(profileRaw) ? (profileRaw as Profile) : "driving";

    if (fromLat == null || fromLng == null || toLat == null || toLng == null) {
      return res.status(400).json({ error: "fromLat, fromLng, toLat e toLng são obrigatórios." });
    }

    try {
      const url =
        `https://router.project-osrm.org/route/v1/${profile}/` +
        `${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson`;

      const response = await withTimeout(
        fetch(url, { headers: { "User-Agent": "QuemFaz/1.0 (protótipo — contato: suporte@quemfaz.app)" } }),
        8000
      );
      if (!response.ok) throw new Error(`OSRM respondeu ${response.status}`);
      const data = await response.json();

      const route = data?.routes?.[0];
      if (!route?.geometry?.coordinates) {
        return res.status(404).json({ error: "Não foi possível calcular uma rota entre os pontos informados." });
      }

      const coordinates = (route.geometry.coordinates as [number, number][]).map(
        ([lng, lat]) => ({ lat, lng })
      );

      res.json({
        coordinates,
        distanceKm: Math.round((route.distance / 1000) * 10) / 10,
        durationMin: Math.round(route.duration / 60),
        profile,
      });
    } catch (err) {
      console.error("Erro no roteamento:", err);
      res.status(502).json({ error: "Serviço de roteamento indisponível no momento." });
    }
  });

  return router;
}
