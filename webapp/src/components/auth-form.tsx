import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";

export function AuthCard({ title, description = "Accédez à votre espace parent ou professeur.", logoSrc = "/assets/mp2-logo.png",
  returnHref = "/", children }: { title: string; description?: string; logoSrc?: string; returnHref?: string; children: ReactNode }) {
  return (
    <main className="relative min-h-dvh overflow-hidden bg-background">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_#e2efe9_0%,_transparent_50%),radial-gradient(ellipse_at_bottom_left,_#fbe9da_0%,_transparent_45%)]" />
      <div className="relative mx-auto grid min-h-dvh w-full max-w-[1400px] items-center gap-8 px-4 py-8 sm:px-6 lg:grid-cols-2 lg:gap-12 lg:px-10">
        <div className="hidden lg:block">
          <img src={logoSrc} alt="MP²" className="mb-6 h-16 w-16 rounded-2xl" />
          <h1 className="font-display text-4xl font-black leading-tight text-primary xl:text-5xl">Mon Prof Perso</h1>
          <p className="mt-4 max-w-md text-lg text-muted-foreground">Soutien scolaire à domicile en Côte d&apos;Ivoire.</p>
        </div>
        <div>
          <a href={returnHref} className="mb-4 inline-block text-sm text-muted-foreground hover:text-foreground">← Retour au site</a>
          <Card className="shadow-lg">
            <CardHeader>
              <CardTitle className="text-2xl">{title}</CardTitle>
              <CardDescription>{description}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">{children}</CardContent>
          </Card>
        </div>
      </div>
    </main>
  );
}

type AuthTab = "login" | "signup";

export function AuthTabs({ tab, onChange, disabled }: { tab: AuthTab; onChange: (tab: AuthTab) => void; disabled?: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {(["login", "signup"] as const).map((value) => (
        <Button key={value} type="button" variant={tab === value ? "secondary" : "outline"} disabled={disabled}
          onClick={() => onChange(value)}>
          {value === "login" ? "Connexion" : "Inscription"}
        </Button>
      ))}
    </div>
  );
}

type RegistrationIdentityProps = {
  role: string;
  onRoleChange: (role: string) => void;
  name: string;
  onNameChange: (name: string) => void;
  autoComplete?: string;
};

export function RegistrationIdentity({ role, onRoleChange, name, onNameChange, autoComplete = "name" }: RegistrationIdentityProps) {
  return (
    <>
      <div className="space-y-1.5">
        <Label htmlFor="role">Je suis</Label>
        <Select id="role" value={role} onChange={(event) => onRoleChange(event.target.value)}>
          <option value="parent">Un parent / responsable</option>
          <option value="student">Un élève</option>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="name">Nom complet</Label>
        <Input id="name" required maxLength={120} autoComplete={autoComplete} value={name}
          onChange={(event) => onNameChange(event.target.value)} />
      </div>
    </>
  );
}

type ConsentProps = { checked: boolean; onChange: (value: boolean) => void };

export function RegistrationConsent({ checked, onChange, termsHref, privacyHref, version }: ConsentProps & {
  termsHref: string; privacyHref: string; version?: string;
}) {
  return (
    <>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" required checked={checked} onChange={(event) => onChange(event.target.checked)} className="mt-1" />
        <span>J&apos;accepte les <a href={termsHref} target="_blank" rel="noreferrer" className="underline">CGU</a> et la <a href={privacyHref}
          target="_blank" rel="noreferrer" className="underline">politique de confidentialité</a>.</span>
      </label>
      {version ? <p className="text-xs text-muted-foreground">Version des documents {version}</p> : null}
    </>
  );
}

export function ParentalConsent({ checked, onChange }: ConsentProps) {
  return (
    <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" required checked={checked} onChange={(event) => onChange(event.target.checked)} className="mt-1" />
      <span>Je dispose de l&apos;accord de mon responsable légal.</span>
    </label>
  );
}

export function VerificationCodeField({ code, onCodeChange, remainingMs, autoComplete = "one-time-code" }: {
  code: string; onCodeChange: (value: string) => void; remainingMs: number; autoComplete?: string;
}) {
  return (
    <>
      <div className="space-y-1.5">
        <Label htmlFor="code">Code à 6 chiffres</Label>
        <Input id="code" autoFocus required inputMode="numeric" autoComplete={autoComplete} pattern="[0-9]{6}" maxLength={6}
          value={code} onChange={(event) => onCodeChange(event.target.value.replace(/\D/g, ""))} />
      </div>
      <p className="text-xs text-muted-foreground">{remainingMs <= 0
        ? "Code expiré." : `Code valable encore ${Math.ceil(remainingMs / 60_000)} minute(s).`}</p>
    </>
  );
}

export function VerificationActions({ waitMs, onResend, onRestart, disabled }: {
  waitMs: number; onResend: () => void; onRestart: () => void; disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-3">
      <Button type="button" variant="outline" disabled={disabled || waitMs > 0} onClick={onResend}>
        {waitMs > 0 ? `Renvoyer dans ${Math.ceil(waitMs / 1000)} s` : "Renvoyer un code"}
      </Button>
      <Button type="button" variant="ghost" disabled={disabled} onClick={onRestart}>Recommencer</Button>
    </div>
  );
}
