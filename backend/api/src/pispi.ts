import { request } from "node:https";
import { isIP } from "node:net";
import { PaymentUnavailableError } from "./payments";

export const PISPI_KEYS = ["PISPI_ENABLED", "PISPI_API_URL", "PISPI_TOKEN_URL", "PISPI_API_KEY", "PISPI_CLIENT_ID",
  "PISPI_CLIENT_SECRET", "PISPI_TLS_CERT_B64", "PISPI_TLS_KEY_B64", "PISPI_TLS_CA_B64",
  "PISPI_MERCHANT_ALIAS", "PISPI_SCOPE_PREFIX"] as const;

export const piSpiAliasPattern = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

export function piSpiAvailable(): boolean {
  return process.env.PISPI_ENABLED === "true" && PISPI_KEYS.slice(1, 8).every(key => Boolean(process.env[key]?.trim()))
    && piSpiAliasPattern.test(process.env.PISPI_MERCHANT_ALIAS ?? "");
}

function endpoint(value: string): URL {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash || isIP(url.hostname)) {
    throw new PaymentUnavailableError();
  }
  return url;
}

function configuration() {
  if (!piSpiAvailable()) throw new PaymentUnavailableError();
  const api = endpoint(process.env.PISPI_API_URL!);
  const token = endpoint(process.env.PISPI_TOKEN_URL!);
  if (process.env.APP_ENV === "production" && [api, token].some(url => /^sandbox\./i.test(url.hostname))) {
    throw new PaymentUnavailableError();
  }
  return { api, token, alias: process.env.PISPI_MERCHANT_ALIAS!.toLowerCase() };
}

function providerUnavailable() {
  return Object.assign(new Error("La réponse de PI-SPI est indisponible. Vérifiez à nouveau dans un instant."),
    { statusCode: 502, code: "pispi_unavailable" });
}

async function json(url: URL, method: "POST" | "GET", headers: Record<string, string>, body?: string): Promise<any> {
  const ca = process.env.PISPI_TLS_CA_B64;
  return new Promise((resolve, reject) => {
    const req = request(url, {
      method, headers, signal: AbortSignal.timeout(12_000),
      cert: Buffer.from(process.env.PISPI_TLS_CERT_B64!, "base64"),
      key: Buffer.from(process.env.PISPI_TLS_KEY_B64!, "base64"),
      ...(ca ? { ca: Buffer.from(ca, "base64") } : {}),
    }, response => {
      if (response.statusCode === 404 && method === "GET") {
        response.resume();
        resolve(null);
        return;
      }
      if (response.statusCode !== 200) {
        response.resume();
        reject(providerUnavailable());
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      response.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > 128 * 1024) { response.destroy(); reject(providerUnavailable()); return; }
        chunks.push(chunk);
      });
      response.on("error", () => reject(providerUnavailable()));
      response.on("end", () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); }
        catch { reject(providerUnavailable()); }
      });
    });
    req.on("error", () => reject(providerUnavailable()));
    req.end(body);
  });
}

type Config = ReturnType<typeof configuration>;
async function authenticated(config: Config, path: string, scopes: string[], body?: Record<string, unknown>) {
  const prefix = process.env.PISPI_SCOPE_PREFIX ?? "piz/";
  const form = new URLSearchParams({
    grant_type: "client_credentials", client_id: process.env.PISPI_CLIENT_ID!,
    client_secret: process.env.PISPI_CLIENT_SECRET!, scope: scopes.map(scope => prefix + scope).join(" "),
  });
  const { access_token: token } = await json(config.token, "POST", {
    "Content-Type": "application/x-www-form-urlencoded",
  }, form.toString());
  if (typeof token !== "string" || !token || /[\r\n]/.test(token)) throw providerUnavailable();
  const target = new URL(config.api.href.replace(/\/$/, "") + path);
  return json(target, body ? "POST" : "GET", {
    Authorization: `Bearer ${token}`, "x-api-key": process.env.PISPI_API_KEY!,
    "Content-Type": "application/json", Accept: "application/json",
  }, body ? JSON.stringify(body) : undefined);
}

export function piSpiTxId(id: string): string {
  return id.replace(/-/g, "");
}

export async function requestPiSpiPayment(id: string, amount: number, payer: string, paymentDeadline: Date): Promise<void> {
  const config = configuration();
  const txId = piSpiTxId(id);
  if (paymentDeadline <= new Date(Date.now() + 15_000)) throw providerUnavailable();
  const response = await authenticated(config, "/demandes-paiements", ["demande_paiement.write"], {
    txId, montant: amount, payeurAlias: payer, payeAlias: config.alias,
    confirmation: false, categorie: "521", dateLimitePaiement: paymentDeadline.toISOString(), motif: "Mon Prof Perso",
  });
  if (response?.txId === txId && (response.statut === "ENVOYE"
    || (response.statut === "REJETE" && response.statutRaison === "DU03"))) return;
  throw providerUnavailable();
}

type Payment = { statut?: string; montant?: number; txId?: string; end2endId?: string; payeAlias?: string; payeurAlias?: string };

export function validPiSpiProof(demand: Payment | null, receipt: Payment | null, txId: string, amount: number, merchant: string): boolean {
  return Boolean(demand && receipt && demand.statut === "IRREVOCABLE" && receipt.statut === "IRREVOCABLE"
    && demand.txId === txId && demand.montant === amount && receipt.montant === amount
    && demand.payeAlias?.toLowerCase() === merchant && receipt.payeAlias?.toLowerCase() === merchant
    && demand.end2endId && receipt.end2endId === demand.end2endId);
}

export async function verifyPiSpiPayment(id: string, amount: number): Promise<{ reference: string; payer: string } | null> {
  const config = configuration();
  const txId = piSpiTxId(id);
  const demand = await authenticated(config, "/demandes-paiements/" + txId, ["demande_paiement.read"]);
  if (demand?.statut !== "IRREVOCABLE" || typeof demand.end2endId !== "string" || !/^[A-Za-z0-9]{1,35}$/.test(demand.end2endId)
    || !piSpiAliasPattern.test(demand.payeurAlias ?? "")) return null;
  const receipt = await authenticated(config, "/paiements/" + demand.end2endId, ["paiement.read"]);
  if (!validPiSpiProof(demand, receipt, txId, amount, config.alias)) return null;
  return { reference: demand.end2endId, payer: demand.payeurAlias.toLowerCase() };
}
