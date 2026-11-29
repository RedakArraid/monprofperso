import { StrictMode, useEffect, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { PhoneNumberField } from "@/components/phone-number-field";
import { ivoryCoast, type PhoneCountry } from "@/lib/phone-countries";
import "./index.css";

declare const __MPP_SIGNUP_COUNTRIES__: PhoneCountry[];

const fixturePhone = "0000000000";
const fixtureCode = "123456";
const codeDuration = 10 * 60 * 1000;
const resendDelay = 60 * 1000;
const profiles = { parent: "Parent de test", student: "Élève de test" } as const;

export function SignupSandbox() {
  const [role, setRole] = useState<keyof typeof profiles>("parent");
  const [country, setCountry] = useState(ivoryCoast.code);
  const [agreed, setAgreed] = useState(false);
  const [parentalAgreement, setParentalAgreement] = useState(false);
  const [issuedAt, setIssuedAt] = useState<number>();
  const [now, setNow] = useState(Date.now);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [finished, setFinished] = useState(false);
  const remaining = issuedAt === undefined ? 0 : issuedAt + codeDuration - now;
  const waitToResend = issuedAt === undefined ? 0 : Math.max(0, Math.ceil((issuedAt + resendDelay - now) / 1000));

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
      if (agreed && (role === "parent" || parentalAgreement)) issueCode();
    } else if (Date.now() >= issuedAt + codeDuration) {
      setError("Le code a expiré. Demandez un nouveau code.");
    } else if (code !== fixtureCode) {
      setError("Code incorrect. Saisissez le code de test affiché.");
    } else {
      setError("");
      setFinished(true);
    }
  }

  function reset() {
    setIssuedAt(undefined);
    setFinished(false);
    setAgreed(false);
    setParentalAgreement(false);
    setCode("");
    setError("");
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-[radial-gradient(ellipse_at_top_right,_#e2efe9_0%,_#f2f2f2_50%,_#fbe9da_100%)] px-4 py-8">
      <div className="w-full max-w-md">
        <div className="mb-5 flex items-center gap-3">
          <img src="/recette-inscription/logo.png" alt="" className="size-11 rounded-xl" />
          <p className="font-display text-lg font-bold text-primary">Mon Prof Perso</p>
        </div>
        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle className="text-2xl">{finished ? "Inscription de test réussie" : issuedAt === undefined ? "Tester l’inscription" : "Vérifier le code de test"}</CardTitle>
            <CardDescription>Le parcours utilise un profil fictif et simule la vérification WhatsApp dans ce navigateur.</CardDescription>
          </CardHeader>
          <CardContent>
            {finished ? (
              <div className="space-y-4">
                <p role="status">Le parcours de {profiles[role]} est terminé. Aucun compte réel n’a été créé.</p>
                <Button type="button" onClick={reset}>Refaire le test</Button>
              </div>
            ) : (
              <form className="space-y-4" onSubmit={submit}>
                {issuedAt === undefined ? (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="role">Je suis</Label>
                      <Select id="role" value={role} onChange={(event) => {
                        setRole(event.target.value === "student" ? "student" : "parent");
                        setParentalAgreement(false);
                      }}>
                        <option value="parent">Un parent / responsable</option>
                        <option value="student">Un élève</option>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="name">Nom complet</Label>
                      <Input id="name" autoComplete="off" readOnly value={profiles[role]} />
                    </div>
                    <PhoneNumberField countries={__MPP_SIGNUP_COUNTRIES__} country={country} onCountryChange={setCountry}
                      phone={fixturePhone} />
                    <label className="flex items-start gap-2 text-sm">
                      <input className="mt-1" type="checkbox" required checked={agreed} onChange={(event) => setAgreed(event.target.checked)} />
                      <span>J’accepte de participer avec ce profil fictif.</span>
                    </label>
                    {role === "student" ? (
                      <label className="flex items-start gap-2 text-sm">
                        <input className="mt-1" type="checkbox" required checked={parentalAgreement} onChange={(event) => setParentalAgreement(event.target.checked)} />
                        <span>Je simule l’accord du représentant légal.</span>
                      </label>
                    ) : null}
                  </>
                ) : (
                  <>
                    <p className="rounded-lg bg-secondary px-3 py-2 text-sm text-primary">Code de test <strong>{fixtureCode}</strong></p>
                    <div className="space-y-1.5">
                      <Label htmlFor="code">Code à 6 chiffres</Label>
                      <Input id="code" autoFocus autoComplete="off" inputMode="numeric" maxLength={6}
                        required pattern="[0-9]{6}" value={code}
                        onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} />
                    </div>
                    <p className="text-xs text-muted-foreground">{remaining <= 0
                      ? "Code expiré." : `Code valable encore ${Math.ceil(remaining / 60_000)} min.`}</p>
                  </>
                )}
                {error ? <p role="alert" className="text-sm font-semibold text-destructive">{error}</p> : null}
                <Button className="w-full" type="submit" disabled={issuedAt !== undefined && remaining <= 0}>
                  {issuedAt === undefined ? "Créer mon compte de test" : "Valider le code"}
                </Button>
                {issuedAt !== undefined ? (
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" onClick={issueCode} disabled={waitToResend > 0}>
                      {waitToResend > 0 ? `Renvoyer dans ${waitToResend} s` : "Renvoyer le code de test"}
                    </Button>
                    <Button type="button" variant="ghost" onClick={reset}>Recommencer</Button>
                  </div>
                ) : null}
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode><SignupSandbox /></StrictMode>,
);
