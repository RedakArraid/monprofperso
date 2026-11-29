import { ChevronDown, Globe } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { ivoryCoast, type PhoneCountry } from "@/lib/phone-countries";

type Props = {
  countries: PhoneCountry[];
  country: string;
  onCountryChange: (country: string) => void;
  phone: string;
  onPhoneChange?: (phone: string) => void;
  disabled?: boolean;
};

export function PhoneNumberField({ countries, country, onCountryChange, phone, onPhoneChange, disabled }: Props) {
  const selected = countries.find(({ code }) => code === country) ?? ivoryCoast;
  const flag = String.fromCodePoint(...Array.from(selected.code, (letter) => 0x1f1e6 + letter.charCodeAt(0) - 65));
  const international = /^(\+|00)/.test(phone.trimStart());

  return (
    <div className="space-y-1.5">
      <Label htmlFor="phone">Téléphone</Label>
      <div className="flex items-center gap-2 rounded-xl border border-input bg-card px-2 py-1 focus-within:ring-2 focus-within:ring-ring">
        <div className="relative flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg bg-muted px-2 text-sm font-semibold">
          {international ? <Globe aria-hidden="true" className="size-4" /> : (
            <><span aria-hidden="true">{flag}</span><span aria-hidden="true">{selected.callingCode}</span></>
          )}
          <ChevronDown aria-hidden="true" className="size-3" />
          <select aria-label="Indicatif du téléphone" value={country} onChange={(event) => onCountryChange(event.target.value)}
            disabled={disabled} className="absolute inset-0 h-full w-full cursor-pointer opacity-0">
            {countries.map(({ code, name, callingCode }) => (
              <option key={code} value={code}>{name} ({callingCode})</option>
            ))}
          </select>
        </div>
        <Input id="phone" type="tel" required autoComplete={onPhoneChange ? "tel" : "off"} value={phone} maxLength={64}
          onChange={onPhoneChange ? (event) => onPhoneChange(event.target.value) : undefined}
          readOnly={!onPhoneChange} disabled={disabled}
          placeholder={country === "CI" ? "07 00 00 00 00" : "Numéro local"} aria-describedby="phone-hint"
          className="min-w-0 border-0 bg-transparent px-1 focus-visible:ring-0" />
      </div>
      <p id="phone-hint" className="sr-only">{onPhoneChange
        ? "Choisissez un indicatif pour saisir un numéro local, ou collez le numéro complet."
        : "Le numéro fixe de test est fictif. Vous pouvez changer l’indicatif."}</p>
    </div>
  );
}
