import { randomBytes } from "node:crypto";
import type { Router } from "express";
import { AuthError, currentUserId } from "./auth";
import { businessWrap, inTransaction, type Queryable } from "./courseOperations";
import { pool } from "./db";
import { requiredString, ValidationError } from "./validate";

export function referralsEnabled(): boolean {
  return process.env.REFERRALS_ENABLED === "true";
}

export async function referralSummary(userId: number, db: Queryable = pool) {
  const { rows } = await db.query(`SELECT r.code, r.earned,
    (SELECT count(*)::int FROM referral_redemptions WHERE referral_id=r.id) AS referred
    FROM referrals r WHERE r.user_id=$1 AND active`, [userId]);
  const redeemed = (await db.query("SELECT 1 FROM referral_redemptions WHERE user_id=$1", [userId])).rowCount === 1;
  return { ...(rows[0] ?? { code: "", referred: 0, earned: 0 }), redeemed, available: true };
}

async function lockVerifiedUser(db: Queryable, userId: number): Promise<void> {
  const { rowCount } = await db.query("SELECT 1 FROM users WHERE id=$1 AND phone_verified_at IS NOT NULL AND deleted_at IS NULL FOR SHARE", [userId]);
  if (!rowCount) throw new AuthError(409, "phone_verification_required", "Vérifiez votre numéro pour utiliser le parrainage");
}

export function registerReferralRoutes(api: Router): void {
  api.post("/referral/code", businessWrap(async (_req, res) => {
    if (!referralsEnabled()) throw new AuthError(503, "referrals_unavailable", "Le parrainage est momentanément indisponible");
    const id = currentUserId(res);
    const result = await inTransaction(async db => {
      await lockVerifiedUser(db, id);
      const code = randomBytes(8).toString("hex").toUpperCase();
      await db.query("INSERT INTO referrals(user_id,code,active) VALUES($1,$2,true) ON CONFLICT (user_id) WHERE active DO NOTHING", [id, code]);
      return referralSummary(id, db);
    });
    res.json(result);
  }));

  api.post("/referral/redeem", businessWrap(async (req, res) => {
    if (!referralsEnabled()) throw new AuthError(503, "referrals_unavailable", "Le parrainage est momentanément indisponible");
    const id = currentUserId(res);
    const code = requiredString(req.body, "code", { max: 16 }).toUpperCase();
    if (!/^[0-9A-F]{16}$/.test(code)) throw new ValidationError("code", "code de parrainage invalide");
    const result = await inTransaction(async db => {
      await lockVerifiedUser(db, id);
      const referral = (await db.query(`SELECT r.id,r.user_id FROM referrals r JOIN users u ON u.id=r.user_id
        WHERE r.active=true AND r.code=$1 AND u.deleted_at IS NULL FOR SHARE OF r`, [code])).rows[0];
      if (!referral) throw new AuthError(404, "referral_not_found", "Code de parrainage introuvable");
      if (referral.user_id === id) throw new ValidationError("code", "vous ne pouvez pas utiliser votre propre code");
      await db.query("INSERT INTO referral_redemptions(user_id,referral_id) VALUES($1,$2) ON CONFLICT (user_id) DO NOTHING", [id, referral.id]);
      const applied = (await db.query("SELECT referral_id FROM referral_redemptions WHERE user_id=$1", [id])).rows[0];
      if (applied?.referral_id !== referral.id) throw new AuthError(409, "referral_already_used", "Un code de parrainage est déjà associé à ce compte");
      return referralSummary(id, db);
    });
    res.json(result);
  }));
}
