import type { Router, Request, Response } from "express";
import { currentUserId } from "./auth";
import { PaymentUnavailableError } from "./payments";
import { ValidationError, optionalEmail, optionalEnum, optionalPhone } from "./validate";
import {
  loadOtpSettings,
  maskOtpSettings,
  mergeOtpSettingsBody,
  saveOtpSettings,
  runOtpIntegrationTest,
} from "./otp";

const OTP_CHANNELS = ["whatsapp", "email"] as const;
type Wrap = (handler: (req: Request, res: Response) => Promise<void>) => (req: Request, res: Response) => void;

export function registerOtpAdminRoutes(admin: Router, wrap: Wrap): void {
  admin.get("/otp-settings", wrap(async (_req, res) => {
    res.json(maskOtpSettings(await loadOtpSettings()));
  }));

  admin.put("/otp-settings", wrap(async (req, res) => {
    const current = await loadOtpSettings();
    const updates = mergeOtpSettingsBody(req.body ?? {}, current);
    await saveOtpSettings(updates, currentUserId(res));
    res.json(maskOtpSettings(await loadOtpSettings()));
  }));

  admin.post("/otp-settings/test", wrap(async (req, res) => {
    const b = req.body ?? {};
    const channel = optionalEnum(b, "channel", OTP_CHANNELS);
    if (!channel) throw new ValidationError("channel", "channel requis (whatsapp ou email)");
    const phone = optionalPhone(b);
    const email = optionalEmail(b);
    const formSettings =
      b.settings && typeof b.settings === "object" && !Array.isArray(b.settings)
        ? (b.settings as Record<string, unknown>)
        : undefined;
    try {
      const result = await runOtpIntegrationTest({
        channel: channel as "whatsapp" | "email",
        phone,
        email,
        formSettings,
      });
      res.json(result);
    } catch (e: any) {
      if (e instanceof ValidationError || e instanceof PaymentUnavailableError) throw e;
      res.status(502).json({
        error: "provider_error",
        message: String(e?.message ?? "échec de l'envoi de test").slice(0, 300),
      });
    }
  }));
}
