import { api, apiBase, ApiError } from "@/lib/api";
import { redirectAfterLogin, useAuth, type User } from "@/lib/auth";
import { isOtpChallenge, type OtpChallenge } from "@/lib/flows";
import { loginDestination } from "@/lib/operations";
import { Button } from "@/components/ui/button";
import { AuthCard, AuthTabs, ParentalConsent, RegistrationConsent, RegistrationIdentity,
  VerificationActions, VerificationCodeField } from "@/components/auth-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { useEffect, useState, type FormEvent } from "react";
import { PhoneNumberField } from "@/components/phone-number-field";
import { ivoryCoast, type PhoneCountry } from "@/lib/phone-countries";

type Session = { session: true; user: User };
type Channels = {
  demo: boolean; whatsapp: boolean; email: boolean; defaultChannel: "whatsapp" | "email";
  consentVersion: string | null; phoneCountries?: PhoneCountry[];
};

function finishLogin(user: User) {
  const next = new URLSearchParams(window.location.hash.split("?")[1] || "").get("next");
  const destination = loginDestination(next);
  if (destination) window.location.href = destination;
  else redirectAfterLogin(user);
}

export function LoginPage() {
  const { login, user, loading } = useAuth();
  const reauthenticate = new URLSearchParams(window.location.hash.split("?")[1] || "").get("reauth") === "1";
  const phoneProof = new URLSearchParams(window.location.hash.split("?")[1] || "").get("phone") === "1";
  const [tab, setTab] = useState<"login" | "signup">(
    window.location.hash.includes("inscription") ? "signup" : "login",
  );
  const [phone, setPhone] = useState(user?.phone || "");
  const [phoneCountry, setPhoneCountry] = useState(ivoryCoast.code);
  const [name, setName] = useState("");
  const [role, setRole] = useState("parent");
  const [consent, setConsent] = useState(false);
  const [parentalConsent, setParentalConsent] = useState(false);
  const [channels, setChannels] = useState<Channels | null>(null);
  const phoneCountries = channels?.phoneCountries ?? [ivoryCoast];
  const [channel, setChannel] = useState<"whatsapp" | "email">("whatsapp");
  const [email, setEmail] = useState("");
  const [challenge, setChallenge] = useState<OtpChallenge | null>(null);
  const [code, setCode] = useState("");
  const [expiresAt, setExpiresAt] = useState(0);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && user && !reauthenticate) finishLogin(user);
    if (user && reauthenticate) setPhone(user.phone);
  }, [loading, user, reauthenticate]);

  useEffect(() => {
    let active = true;
    api<Channels>("/api/auth/otp-channels").then((c) => {
      if (!active) return;
      setChannels(c);
      setChannel(!phoneProof && c.defaultChannel === "email" && c.email ? "email" : "whatsapp");
    }).catch(() => {
      if (active) setErr("Les moyens de vérification sont indisponibles. Réessayez dans un instant.");
    });
    return () => { active = false; };
  }, [phoneProof]);

  useEffect(() => {
    if (!challenge) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [challenge]);

  function acceptResponse(result: unknown) {
    if (isOtpChallenge(result)) {
      setChallenge(result);
      setCode("");
      const time = Date.now();
      setExpiresAt(time + result.expiresInMinutes * 60_000);
      setResendAt(time + 60_000);
      setNow(time);
      return;
    }
    const session = result as Partial<Session> | null;
    if (session?.session !== true || !session.user || !Number.isInteger(session.user.id)) {
      throw new Error("La connexion n'a pas été confirmée. Réessayez.");
    }
    login(session.user);
    finishLogin(session.user);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setErr("");
    setBusy(true);
    try {
      if (challenge) {
        if (Date.now() >= expiresAt) throw new Error("Ce code a expiré. Demandez un nouveau code.");
        acceptResponse(await api("/api/auth/verify-otp", {
          method: "POST", body: { challengeId: challenge.challengeId, code },
        }));
      } else if (tab === "signup") {
        if (!channels?.consentVersion) throw new Error("La version des documents n’a pas pu être chargée. Actualisez la page avant de créer votre compte.");
        if (!consent || (role === "student" && !parentalConsent)) {
          throw new Error("Confirmez les consentements requis pour créer votre compte.");
        }
        acceptResponse(await api("/api/auth/signup", {
          method: "POST",
          body: { fullName: name.trim(), phone: phone.trim(), phoneCountry, role, consent, parentalConsent, consentVersion: channels.consentVersion },
        }));
      } else {
        acceptResponse(await api("/api/auth/login", {
          method: "POST",
          body: { phone: phone.trim(), phoneCountry, channel, email: channel === "email" ? email.trim() : undefined },
        }));
      }
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Connexion impossible");
      if (ex instanceof ApiError && (ex.data as { error?: string } | null)?.error === "consent_version_changed") {
        setConsent(false); setParentalConsent(false); setChallenge(null); setCode(""); setChannels(null);
        try {
          setChannels(await api<Channels>("/api/auth/otp-channels"));
          setErr("Les documents ont changé. Consultez les nouvelles versions puis acceptez-les à nouveau pour continuer.");
        } catch { setErr("Les documents ont changé, mais leur nouvelle version n’a pas pu être chargée. Actualisez la page pour continuer."); }
      }
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    if (!challenge || busy || Date.now() < resendAt) return;
    setErr("");
    setBusy(true);
    try {
      const result = await api("/api/auth/request-otp", {
        method: "POST", body: { challengeId: challenge.challengeId },
      });
      if (!isOtpChallenge(result)) throw new Error("Impossible de renouveler la vérification.");
      acceptResponse(result);
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Envoi impossible");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthCard title={challenge ? "Vérifiez votre identité" : tab === "signup" ? "Créer un compte" : "Connexion"}
      description={reauthenticate ? "Vérifiez à nouveau votre identité pour protéger les données de votre compte." : undefined}>
      {!challenge && !reauthenticate ? (
        <AuthTabs tab={tab} disabled={busy} onChange={(value) => { setTab(value); setErr(""); }} />
      ) : null}
      <form className="space-y-4" onSubmit={submit}>
        {challenge ? (
          <>
            <p className="text-sm">Un code a été envoyé par {challenge.channel === "email" ? "e-mail" : "WhatsApp"} à {challenge.destination}.</p>
            <VerificationCodeField code={code} onCodeChange={setCode} remainingMs={expiresAt - now} />
          </>
        ) : (
          <>
            {tab === "signup" ? (
              <RegistrationIdentity role={role} onRoleChange={setRole} name={name} onNameChange={setName} />
            ) : null}
            <PhoneNumberField countries={phoneCountries} country={phoneCountry} onCountryChange={setPhoneCountry}
              phone={phone} onPhoneChange={setPhone} disabled={busy} />
            {phoneProof ? <p className="text-sm">Vérifiez votre numéro par WhatsApp pour demander un reversement vers ce numéro.</p> : null}
            {tab === "login" && channels?.email && !phoneProof ? (
              <>
                <div className="space-y-1.5"><Label htmlFor="channel">Recevoir le code</Label>
                  <Select id="channel" value={channel} onChange={(e) => setChannel(e.target.value as "whatsapp" | "email")}>
                    <option value="whatsapp" disabled={!channels.whatsapp}>WhatsApp</option><option value="email">Adresse e-mail vérifiée</option>
                  </Select>
                </div>
                {channel === "email" ? <div className="space-y-1.5"><Label htmlFor="email">E-mail déjà vérifié sur votre compte</Label>
                  <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></div> : null}
              </>
            ) : null}
            {tab === "signup" ? (
              <>
                <p className="text-xs text-muted-foreground">Votre numéro sera vérifié par WhatsApp.</p>
                {channels?.consentVersion ? (
                  <RegistrationConsent checked={consent} onChange={setConsent} version={channels.consentVersion}
                    termsHref={`${apiBase()}/api/legal/cgu/file?v=${encodeURIComponent(channels.consentVersion)}`}
                    privacyHref={`${apiBase()}/api/legal/confidentialite/file?v=${encodeURIComponent(channels.consentVersion)}`} />
                ) : <p className="text-sm text-muted-foreground">{channels ? "La création de compte sera disponible à la publication des documents contractuels." : "Chargement des documents contractuels…"}</p>}
                {role === "student" ? <ParentalConsent checked={parentalConsent} onChange={setParentalConsent} /> : null}
              </>
            ) : null}
          </>
        )}
        {err ? <p role="alert" className="text-sm font-semibold text-destructive">{err}</p> : null}
        <Button className="w-full" disabled={busy || (!challenge && tab === "signup" && !channels?.consentVersion) || (Boolean(challenge) && now >= expiresAt)} type="submit">
          {busy ? "Vérification…" : challenge ? "Valider le code" : tab === "signup" ? "Créer mon compte" : "Se connecter"}
        </Button>
      </form>
      {challenge ? (
        <VerificationActions waitMs={resendAt - now} disabled={busy} onResend={() => void resend()}
          onRestart={() => { setChallenge(null); setCode(""); setErr(""); }} />
      ) : channels?.demo ? <p className="text-xs text-muted-foreground">Environnement de démonstration activé par le serveur.</p> : null}
    </AuthCard>
  );
}
