import { createHmac, randomUUID } from "node:crypto";
import type { Router } from "express";
import { AuthError, currentUserId, isDemoMode } from "./auth";
import { businessWrap, inTransaction, integer } from "./courseOperations";
import { pool } from "./db";
import { PaymentUnavailableError, startPaystackCheckout, matchesPayment, paystackRead } from "./payments";
import { requiredString } from "./validate";
import { piSpiAliasPattern, piSpiAvailable, requestPiSpiPayment, verifyPiSpiPayment } from "./pispi";

type Provider = "paystack" | "pispi";
type Product = "group" | "subscription";
type Order = {
  id: string; user_id: number; group_id: number | null; plan_id: number | null; title: string;
  duration_days: number | null; amount: number; provider: Provider | null; status: "pending" | "confirmed" | "review";
  reference: string; expires_at: Date; confirmed_at: Date | null; valid_until: Date | null; checkout_url: string | null;
  delivery_notes?: string | null;
  payer_fingerprint: string | null; checkout_started_at: Date | null; provider_requested_at: Date | null;
};

export function paystackCheckoutAvailable(): boolean {
  return Boolean(process.env.PAYSTACK_SECRET_KEY?.trim()) && process.env.PAYSTACK_MOCK !== "true";
}

function payerFingerprint(value: string): string {
  return createHmac("sha256", process.env.JWT_SECRET ?? "").update(value).digest("hex");
}

export function commerceEnabled(product: Product): boolean {
  return process.env[product === "group" ? "GROUPS_ENABLED" : "SUBSCRIPTIONS_ENABLED"] === "true";
}

function publicGroupRows() {
  return `SELECT g.id,g.tag,g.tag_accent,g.price,g.title,g.detail,g.teacher_initials,g.teacher_name,g.teacher_accent,
    g.capacity,g.kind,g.start_date,g.end_date,g.subscription_plan_id,seats.total AS enrolled, GREATEST(g.capacity-seats.reserved,0) AS places_left
    FROM group_courses g CROSS JOIN LATERAL (
      SELECT count(*) FILTER (WHERE status='confirmed')::int AS total,
        count(*) FILTER (WHERE status='confirmed' OR (status='pending' AND expires_at>now()))::int AS reserved
      FROM commerce_orders WHERE group_id=g.id
    ) seats WHERE g.published`;
}

export async function publicGroups(kind?: string, id?: number) {
  const args = [kind ?? null, id ?? null];
  if (isDemoMode() && !commerceEnabled("group")) {
    return (await pool.query("SELECT id,tag,tag_accent,price,title,detail,teacher_initials,teacher_name,teacher_accent,enrolled,capacity,places_left,kind,start_date,end_date FROM group_courses WHERE ($1::text IS NULL OR kind=$1) AND ($2::int IS NULL OR id=$2) ORDER BY id", args)).rows;
  }
  if (!commerceEnabled("group")) return [];
  return (await pool.query(`${publicGroupRows()} AND ($1::text IS NULL OR g.kind=$1) AND ($2::int IS NULL OR g.id=$2) ORDER BY g.id`, args)).rows;
}

export async function subscriptionPlans() {
  if (isDemoMode() && !commerceEnabled("subscription")) {
    return (await pool.query("SELECT name,detail,price,popular,suffix FROM subscription_plans ORDER BY price")).rows;
  }
  if (!commerceEnabled("subscription")) return [];
  return (await pool.query("SELECT id,name,detail,price,duration_days FROM subscription_plans WHERE published ORDER BY price,id")).rows;
}

function dto(row: Order) {
  return {
    id: row.id, groupId: row.group_id, planId: row.plan_id, title: row.title, amount: row.amount,
    status: row.status === "pending" && row.expires_at <= new Date() ? "expired" : row.status,
    checkoutUrl: row.status === "pending" && row.expires_at > new Date() ? row.checkout_url : null,
    deliveryNotes: row.status === "confirmed" ? row.delivery_notes ?? null : null,
    provider: row.provider, requestSent: Boolean(row.provider_requested_at),
    expiresAt: row.expires_at, confirmedAt: row.confirmed_at, validUntil: row.valid_until,
  };
}

export async function activeSubscription(userId: number) {
  const { rows } = await pool.query(`SELECT * FROM commerce_orders WHERE user_id=$1 AND plan_id IS NOT NULL
    AND status='confirmed' AND valid_until>now() ORDER BY valid_until DESC LIMIT 1`, [userId]);
  return rows[0] ? dto(rows[0]) : null;
}

async function getOrder(id: string, userId: number): Promise<Order> {
  if (!piSpiAliasPattern.test(id)) throw new AuthError(404, "not_found", "Commande introuvable");
  const { rows } = await pool.query<Order>(`SELECT o.*,g.delivery_notes FROM commerce_orders o
    LEFT JOIN group_courses g ON g.id=o.group_id AND o.status='confirmed' WHERE o.id=$1::uuid AND o.user_id=$2`, [id, userId]);
  if (!rows[0]) throw new AuthError(404, "not_found", "Commande introuvable");
  return rows[0];
}

function checkoutReturn(id: string): string {
  const origin = process.env.PUBLIC_WEB_URL || (process.env.NODE_ENV !== "production" ? "http://localhost:5173" : "");
  if (!origin) throw new PaymentUnavailableError();
  const url = new URL("/espace/#/commande/" + id, origin);
  if (process.env.NODE_ENV === "production" && url.protocol !== "https:") throw new PaymentUnavailableError();
  return url.href;
}

async function reserve(userId: number, type: Product, productId: number, provider: Provider | undefined, payer: string | undefined): Promise<Order> {
  const group = type === "group";
  const table = group ? "group_courses" : "subscription_plans";
  const productField = group ? "group_id" : "plan_id";
  return inTransaction(async db => {
    const account = (await db.query(`SELECT role, phone_verified_at FROM users WHERE id=$1 AND deleted_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM account_deletion_requests WHERE user_id=$1 AND status='pending') FOR UPDATE`, [userId])).rows[0];
    if (!account || !["parent", "student"].includes(account.role)) {
      throw new AuthError(403, "purchase_forbidden", "Cette inscription est réservée aux comptes parents et élèves");
    }
    if (!account.phone_verified_at) throw new AuthError(409, "phone_verification_required", "Vérifiez le numéro de votre compte");
    const item = (await db.query(`SELECT * FROM ${table} WHERE id=$1 AND published
      ${group ? "AND (end_date IS NULL OR end_date>=current_date)" : ""} FOR UPDATE`, [productId])).rows[0];
    if (!item) throw new AuthError(404, "not_found", "Offre indisponible");

    const existing = (await db.query<Order>(`SELECT * FROM commerce_orders WHERE user_id=$1
      AND ${group ? "group_id=$2" : "plan_id IS NOT NULL AND $2::int IS NOT NULL"} AND (
      (status='confirmed' ${group ? "" : "AND valid_until>now()"}) OR (status='pending' AND expires_at>now()))
      ORDER BY created_at DESC LIMIT 1`, [userId, productId])).rows[0];
    if (existing) {
      if (!group && existing.plan_id !== productId) throw new AuthError(409, "subscription_exists", "Une formule est déjà active ou en attente");
      if (existing.status === "pending" && provider &&
        (provider !== existing.provider || !payer || existing.payer_fingerprint !== payerFingerprint(payer))) {
        throw new AuthError(409, "payment_in_progress", "Reprenez la commande en cours ou attendez la fin de sa réservation");
      }
      return existing;
    }

    if (group && item.subscription_plan_id) {
      const active = (await db.query(`SELECT 1 FROM commerce_orders WHERE user_id=$1 AND plan_id=$2
        AND status='confirmed' AND valid_until>now()`, [userId, item.subscription_plan_id])).rowCount;
      if (!active) throw new AuthError(409, "subscription_required", "Ce groupe est réservé aux membres de la formule associée");
    }
    if (group) {
      const held = (await db.query(`SELECT count(*)::int AS total FROM commerce_orders WHERE group_id=$1
        AND (status='confirmed' OR (status='pending' AND expires_at>now()))`, [productId])).rows[0].total;
      if (held >= item.capacity) throw new AuthError(409, "group_full", "Ce groupe est complet");
    }
    if (item.price > 0) {
      if (!provider || (provider === "pispi" ? !piSpiAvailable() : !paystackCheckoutAvailable())) throw new PaymentUnavailableError();
      if (!payer) throw new AuthError(400, "payer_required", "Renseignez les coordonnées de paiement");
    }

    const id = randomUUID();
    const { rows } = await db.query<Order>(`INSERT INTO commerce_orders
      (id,user_id,${productField},title,duration_days,amount,status,reference,provider,expires_at,confirmed_at,valid_until,payer_fingerprint)
      VALUES ($1,$2,$3,$4,$5,$6,CASE WHEN $6=0 THEN 'confirmed' ELSE 'pending' END,$7,
        CASE WHEN $6=0 THEN NULL ELSE $8 END,now()+CASE WHEN $8='pispi' THEN interval '155 seconds' ELSE interval '20 minutes' END,
        CASE WHEN $6=0 THEN now() END,CASE WHEN $6=0 THEN now()+$5::int*interval '1 day' END,$9) RETURNING *`,
    [id, userId, productId, item.title ?? item.name, item.duration_days ?? null, item.price, "mpp-order-" + id, provider ?? null, item.price > 0 && payer ? payerFingerprint(payer) : null]);
    return rows[0];
  });
}

async function openCheckout(order: Order, payer?: string): Promise<void> {
  if (order.status !== "pending" || order.provider_requested_at || !payer || order.expires_at <= new Date()) return;
  const callback = order.provider === "paystack" ? checkoutReturn(order.id) : null;
  const claimed = await pool.query(`UPDATE commerce_orders SET checkout_started_at=now() WHERE id=$1
    AND status='pending' AND expires_at>now() AND provider_requested_at IS NULL
    AND (checkout_started_at IS NULL OR checkout_started_at<now()-interval '45 seconds')`, [order.id]);
  if (!claimed.rowCount) return;
  let url: string | null = null;
  if (order.provider === "pispi") {
    await requestPiSpiPayment(order.id, order.amount, payer, new Date(order.expires_at.getTime() - 35_000));
  } else if (callback) {
    url = await startPaystackCheckout(order.reference, order.amount, payer, callback);
  }
  await pool.query("UPDATE commerce_orders SET checkout_url=$2,provider_requested_at=now() WHERE id=$1 AND status='pending'", [order.id, url]);
}

// A callback redirect is never proof. Both client refresh and signed webhook use
// this settlement path, which creates at most one entitlement.
export async function settleCommercePaystack(reference: string, proof: any): Promise<void> {
  const order = (await pool.query<Order>("SELECT * FROM commerce_orders WHERE reference=$1 AND provider='paystack'", [reference])).rows[0];
  if (!order || order.status !== "pending" || !matchesPayment(proof, {
    amount: order.amount, paystack_reference: order.reference,
  })) return;
  await settleOrder(order, reference);
}

async function settleOrder(order: Order, providerReference: string): Promise<void> {
  await inTransaction(async db => {
    const owner = (await db.query(`SELECT deleted_at, EXISTS (SELECT 1 FROM account_deletion_requests
      WHERE user_id=$1 AND status='pending') AS closing FROM users WHERE id=$1 FOR UPDATE`, [order.user_id])).rows[0];
    if (order.group_id) await db.query("SELECT id FROM group_courses WHERE id=$1 FOR UPDATE", [order.group_id]);
    await db.query(`UPDATE commerce_orders SET status=CASE WHEN expires_at<=now() OR $2 THEN 'review' ELSE 'confirmed' END,
      confirmed_at=CASE WHEN expires_at>now() AND NOT $2 THEN now() END,
      valid_until=CASE WHEN expires_at>now() AND NOT $2 THEN now()+duration_days*interval '1 day' END,
      checkout_url=NULL,provider_reference=$3
      WHERE id=$1 AND status='pending'`, [order.id, Boolean(owner?.deleted_at || owner?.closing), providerReference]);
  });
}

async function reconcileOrder(order: Order): Promise<void> {
  if (order.status !== "pending" || !order.checkout_started_at) return;
  const { rowCount } = await pool.query(`UPDATE commerce_orders SET last_checked_at=now()
    WHERE id=$1 AND status='pending' AND (last_checked_at IS NULL OR last_checked_at<now()-interval '15 seconds')`, [order.id]);
  if (!rowCount) return;
  if (order.provider === "paystack") {
    const proof = await paystackRead("/transaction/verify/" + order.reference);
    await settleCommercePaystack(order.reference, proof);
  } else if (order.provider === "pispi") {
    const proof = await verifyPiSpiPayment(order.id, order.amount);
    if (proof && payerFingerprint(proof.payer) === order.payer_fingerprint) await settleOrder(order, proof.reference);
  }
}

export async function reconcileCommerceOrders(limit: number): Promise<{ errors: number }> {
  const providers = [...(paystackCheckoutAvailable() ? ["paystack"] : []), ...(piSpiAvailable() ? ["pispi"] : [])];
  if (!providers.length) return { errors: 0 };
  const { rows } = await pool.query<Order>(`SELECT * FROM commerce_orders WHERE status='pending'
    AND provider=ANY($1::text[]) AND provider_requested_at IS NOT NULL AND expires_at>now()-interval '24 hours'
    AND (last_checked_at IS NULL OR last_checked_at<now()-CASE WHEN expires_at>now() THEN interval '45 seconds' ELSE interval '10 minutes' END)
    ORDER BY (expires_at>now()) DESC,last_checked_at NULLS FIRST,created_at LIMIT $2`, [providers, limit]);
  const results = await Promise.allSettled(rows.map(reconcileOrder));
  return { errors: results.filter(result => result.status === "rejected").length };
}

export function registerCommerceRoutes(api: Router): void {
  api.get("/commerce/orders", businessWrap(async (_req, res) => {
    const { rows } = await pool.query<Order>(`SELECT o.*,g.delivery_notes FROM commerce_orders o
      LEFT JOIN group_courses g ON g.id=o.group_id AND o.status='confirmed'
      WHERE o.user_id=$1 ORDER BY o.created_at DESC LIMIT 50`, [currentUserId(res)]);
    res.json(rows.map(dto));
  }));
  api.get("/commerce/orders/:id", businessWrap(async (req, res) => {
    res.json(dto(await getOrder(String(req.params.id), currentUserId(res))));
  }));
  api.post("/commerce/orders", businessWrap(async (req, res) => {
    const type = req.body?.type;
    if (type !== "group" && type !== "subscription") throw new AuthError(400, "product_invalid", "Type d’offre inconnu");
    if (!commerceEnabled(type)) throw new AuthError(503, "offer_unavailable", "Les inscriptions à cette offre sont indisponibles");
    const productId = integer(req.body?.productId, "productId", 1, 2147483647);
    const provider = req.body?.provider;
    if (provider !== undefined && provider !== "paystack" && provider !== "pispi") {
      throw new AuthError(400, "provider_invalid", "Moyen de paiement inconnu");
    }
    const payer = provider === "pispi"
      ? requiredString(req.body, "payerAlias", { max: 36 }).toLowerCase()
      : provider === "paystack" ? requiredString(req.body, "email", { max: 254 }).toLowerCase() : undefined;
    if (payer && !(provider === "pispi" ? piSpiAliasPattern : /^[^\s@]+@[^\s@]+\.[^\s@]+$/).test(payer)) {
      throw new AuthError(400, "payer_invalid", provider === "pispi" ? "Saisissez un alias PI-SPI valide" : "Saisissez une adresse e-mail valide");
    }
    const order = await reserve(currentUserId(res), type, productId, provider, payer);
    await openCheckout(order, provider === order.provider ? payer : undefined);
    res.json(dto(await getOrder(order.id, order.user_id)));
  }));
  api.post("/commerce/orders/:id/refresh", businessWrap(async (req, res) => {
    const userId = currentUserId(res);
    const id = String(req.params.id);
    const order = await getOrder(id, userId);
    await reconcileOrder(order);
    res.json(dto(await getOrder(id, userId)));
  }));
}

export function registerCommerceAdminRoutes(api: Router): void {
  api.get("/commerce/orders", businessWrap(async (_req, res) => {
    const { rows } = await pool.query("SELECT id,user_id,title,amount,provider,reference,provider_reference,status,created_at,expires_at,confirmed_at FROM commerce_orders ORDER BY created_at DESC LIMIT 100");
    res.json(rows);
  }));
  api.get("/subscription/plans", businessWrap(async (_req, res) => {
    res.json((await pool.query("SELECT * FROM subscription_plans ORDER BY id")).rows);
  }));
  api.post("/subscription/plans", businessWrap(async (req, res) => {
    const name = requiredString(req.body, "name", { max: 100 });
    const detail = requiredString(req.body, "detail", { max: 1000 });
    const price = integer(req.body?.price, "price", 0, 1_000_000);
    const days = integer(req.body?.durationDays, "durationDays", 1, 366);
    const { rows } = await pool.query(`INSERT INTO subscription_plans(name,detail,price,duration_days,published)
      VALUES ($1,$2,$3,$4,$5) RETURNING *`, [name, detail, price, days, req.body?.published === true]);
    res.status(201).json(rows[0]);
  }));
  api.put("/subscription/plans/:id/publication", businessWrap(async (req, res) => {
    const id = integer(req.params.id, "id", 1, 2147483647);
    if (typeof req.body?.published !== "boolean") throw new AuthError(400, "publication_invalid", "Publication invalide");
    const { rows } = await pool.query(`UPDATE subscription_plans SET published=$2 WHERE id=$1
      AND (NOT $2 OR duration_days IS NOT NULL) RETURNING *`, [id, req.body.published]);
    if (!rows[0]) throw new AuthError(404, "not_found", "Formule publiable introuvable");
    res.json(rows[0]);
  }));
  api.put("/groups/:id/publication", businessWrap(async (req, res) => {
    const id = integer(req.params.id, "id", 1, 2147483647);
    if (typeof req.body?.published !== "boolean") throw new AuthError(400, "publication_invalid", "Publication invalide");
    const { rows } = await pool.query(`UPDATE group_courses SET published=$2 WHERE id=$1
      AND (NOT $2 OR (capacity>0 AND price>=0)) RETURNING *`, [id, req.body.published]);
    if (!rows[0]) throw new AuthError(404, "not_found", "Groupe publiable introuvable ou capacité absente");
    res.json(rows[0]);
  }));
}
