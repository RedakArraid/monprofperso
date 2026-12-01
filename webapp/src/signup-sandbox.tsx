import { StrictMode, useEffect, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { AuthCard, AuthTabs, ParentalConsent, RegistrationConsent, RegistrationIdentity,
  VerificationActions, VerificationCodeField } from "@/components/auth-form";
import { Button } from "@/components/ui/button";
import { PhoneNumberField } from "@/components/phone-number-field";
import { ivoryCoast, type PhoneCountry } from "@/lib/phone-countries";
import "./index.css";
import "./signup-sandbox-fonts.css";

declare const __MPP_SIGNUP_COUNTRIES__: PhoneCountry[];

const path = import.meta.env.BASE_URL;
const verificationCode = "123456";
const codeDuration = 10 * 60 * 1000;
const resendDelay = 60 * 1000;

export function SignupSandbox() {
  const [tab, setTab] = useState<"login" | "signup">("signup");
  const [role, setRole] = useState("parent");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [country, setCountry] = useState(ivoryCoast.code);
  const [agreed, setAgreed] = useState(false);
  const [parentalAgreement, setParentalAgreement] = useState(false);
  const [issuedAt, setIssuedAt] = useState<number>();
  const [now, setNow] = useState(Date.now);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [finished, setFinished] = useState(false);
  const remaining = issuedAt === undefined ? 0 : issuedAt + codeDuration - now;
  const waitToResend = issuedAt === undefined ? 0 : issuedAt + resendDelay - now;

  useEffect(() => {
    if (issuedAt === undefined || finished) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [issuedAt, finished]);

  function issueCode() {
    const time = Date.now();
    setIssuedAt(time);
    setNow(time);
    setCode("");
    setError("");
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (issuedAt === undefined) {
      if (tab === "signup" && (!name.trim() || !agreed || (role === "student" && !parentalAgreement))) {
        setError("Vérifiez votre nom et les autorisations demandées.");
        return;
      }
      const number = phone.trim().replace(/[\s().-]/g, "");
      if (!/^(?:\+|00)?[0-9]{7,15}$/.test(number)) {
        setError("Vérifiez le numéro et le pays sélectionné.");
        return;
      }
      issueCode();
    } else if (Date.now() >= issuedAt + codeDuration) {
      setError("Ce code a expiré. Demandez un nouveau code.");
    } else if (code !== verificationCode) {
      setError("Code incorrect. Réessayez.");
    } else {
      setName("");
      setPhone("");
      setCode("");
      setError("");
      setFinished(true);
    }
  }

  function restartVerification() {
    setIssuedAt(undefined);
    setCode("");
    setError("");
  }

  const document = new URLSearchParams(window.location.search).get("document");
  if (document === "cgu" || document === "confidentialite") {
    return (
      <AuthCard title={document === "cgu" ? "Conditions générales d’utilisation" : "Politique de confidentialité"}
        description="Ce document sera disponible après sa publication." logoSrc={path + "logo.png"} returnHref={path}>
        <a href={path} className="text-sm font-semibold text-primary">Retour à l’inscription</a>
      </AuthCard>
    );
  }

  return (
    <AuthCard title={finished ? "Vérification terminée" : issuedAt !== undefined ? "Vérifiez votre identité"
      : tab === "signup" ? "Créer un compte" : "Connexion"}
      logoSrc={path + "logo.png"} returnHref="/">
      {finished ? (
        <a href={path} className="text-sm font-semibold text-primary">Retour à l’inscription</a>
      ) : (
        <>
          {issuedAt === undefined ? (
            <AuthTabs tab={tab} onChange={(value) => { setTab(value); setError(""); }} />
          ) : null}
          <form className="space-y-4" autoComplete="off" onSubmit={submit}>
            {issuedAt !== undefined ? (
              <>
                <p className="text-sm">Saisissez votre code de vérification.</p>
                <VerificationCodeField code={code} onCodeChange={setCode} remainingMs={remaining} autoComplete="off" />
              </>
            ) : (
              <>
                {tab === "signup" ? (
                  <RegistrationIdentity role={role} onRoleChange={setRole} name={name} onNameChange={setName} autoComplete="off" />
                ) : null}
                <PhoneNumberField countries={__MPP_SIGNUP_COUNTRIES__} country={country} onCountryChange={setCountry}
                  phone={phone} onPhoneChange={setPhone} autoComplete="off" />
                {tab === "signup" ? (
                  <>
                    <p className="text-xs text-muted-foreground">Vérifiez votre numéro pour continuer.</p>
                    <RegistrationConsent checked={agreed} onChange={setAgreed}
                      termsHref={path + "?document=cgu"} privacyHref={path + "?document=confidentialite"} />
                    {role === "student" ? <ParentalConsent checked={parentalAgreement} onChange={setParentalAgreement} /> : null}
                  </>
                ) : null}
              </>
            )}
            {error ? <p role="alert" className="text-sm font-semibold text-destructive">{error}</p> : null}
            <Button className="w-full" type="submit" disabled={issuedAt !== undefined && remaining <= 0}>
              {issuedAt !== undefined ? "Valider le code" : tab === "signup" ? "Créer mon compte" : "Se connecter"}
            </Button>
          </form>
          {issuedAt !== undefined ? (
            <VerificationActions waitMs={waitToResend} onResend={issueCode} onRestart={restartVerification} />
          ) : null}
        </>
      )}
    </AuthCard>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode><SignupSandbox /></StrictMode>,
);
