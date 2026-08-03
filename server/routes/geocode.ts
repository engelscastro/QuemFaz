import { Router, Request, Response } from "express";
import { cleanNumber } from "../middleware";

/**
 * Geocodificação reversa: converte coordenadas GPS em um endereço legível.
 * Usa o Nominatim (OpenStreetMap), gratuito e sem chave de API.
 *
 * Feito no servidor (não direto do navegador) por duas razões:
 *  - Política de uso do Nominatim exige um User-Agent identificável, que só o servidor controla;
 *  - Evita ter que liberar mais um domínio de terceiro no CSP/CORS do navegador do cliente.
 */

const STATE_ABBR: Record<string, string> = {
  "Acre": "AC", "Alagoas": "AL", "Amapá": "AP", "Amazonas": "AM", "Bahia": "BA",
  "Ceará": "CE", "Distrito Federal": "DF", "Espírito Santo": "ES", "Goiás": "GO",
  "Maranhão": "MA", "Mato Grosso": "MT", "Mato Grosso do Sul": "MS", "Minas Gerais": "MG",
  "Pará": "PA", "Paraíba": "PB", "Paraná": "PR", "Pernambuco": "PE", "Piauí": "PI",
  "Rio de Janeiro": "RJ", "Rio Grande do Norte": "RN", "Rio Grande do Sul": "RS",
  "Rondônia": "RO", "Roraima": "RR", "Santa Catarina": "SC", "São Paulo": "SP",
  "Sergipe": "SE", "Tocantins": "TO",
};

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms).unref()),
  ]);
}

function formatAddress(addr: Record<string, string>): string | null {
  const street = addr.road || addr.pedestrian || addr.cycleway || addr.footway;
  if (!street) return null;
  const number = addr.house_number;
  const neighbourhood = addr.suburb || addr.neighbourhood || addr.city_district || addr.quarter;
  const city = addr.city || addr.town || addr.village || addr.municipality;
  const state = addr.state ? (STATE_ABBR[addr.state] || addr.state) : null;

  let line = street;
  if (number) line += `, ${number}`;
  const tail = [neighbourhood, city].filter(Boolean).join(", ");
  if (tail) line += ` - ${tail}`;
  if (state) line += ` - ${state}`;
  return line;
}

export function createGeocodeRouter(): Router {
  const router = Router();

  router.get("/reverse", async (req: Request, res: Response) => {
    const lat = cleanNumber(req.query.lat, -90, 90);
    const lng = cleanNumber(req.query.lng, -180, 180);
    if (lat == null || lng == null) {
      return res.status(400).json({ error: "lat (-90..90) e lng (-180..180) são obrigatórios." });
    }

    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&addressdetails=1&accept-language=pt-BR`;
      const response = await withTimeout(
        fetch(url, { headers: { "User-Agent": "QuemFaz/1.0 (protótipo — contato: suporte@quemfaz.app)" } }),
        6000
      );
      if (!response.ok) throw new Error(`Nominatim respondeu ${response.status}`);
      const data = await response.json();
      const address = data?.address ? formatAddress(data.address) : null;
      if (!address) {
        return res.status(404).json({ error: "Não foi possível identificar um endereço para esta localização." });
      }
      res.json({ address });
    } catch (err) {
      console.error("Erro na geocodificação reversa:", err);
      res.status(502).json({ error: "Serviço de geocodificação indisponível no momento." });
    }
  });

  return router;
}
