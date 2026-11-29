import { getCountries, getCountryCallingCode, isSupportedCountry, parsePhoneNumberFromString } from "libphonenumber-js";
import { normalizeAuthPhone } from "./auth";
import { optionalString, ValidationError } from "./validate";

const defaultCountry = "CI";
const labels = new Intl.DisplayNames(["fr"], { type: "region" });

export const authPhoneCountries = getCountries()
  .map(code => ({ code, name: labels.of(code) ?? code, callingCode: "+" + getCountryCallingCode(code) }))
  .sort((a, b) => a.code === defaultCountry ? -1 : b.code === defaultCountry ? 1 : a.name.localeCompare(b.name, "fr"));

export function readAuthPhone(body: { phone?: unknown; phoneCountry?: unknown } | undefined): string {
  const raw = optionalString(body, "phone", { max: 64 })?.trim();
  if (!raw) throw new ValidationError("phone", "Indiquez votre numéro de téléphone.");
  if (!/^\+?[\d\s().-]+$/.test(raw)) throw new ValidationError("phone", "Numéro de téléphone invalide.");
  const input = raw.replace(/[\s().-]/g, "");
  const country = body?.phoneCountry ?? defaultCountry;
  if (typeof country !== "string" || !isSupportedCountry(country)) {
    throw new ValidationError("phoneCountry", "Choisissez un pays valide.");
  }

  // The deployed clients already send canonical numbers. Keep their account
  // identifiers intact, including numbers stored before country selection.
  if (body?.phoneCountry === undefined && !input.startsWith("00")) {
    if (!/^\+?\d{8,15}$/.test(input)) throw new ValidationError("phone", "Numéro de téléphone invalide.");
    const legacy = normalizeAuthPhone(input);
    if (/^\+[1-9]\d{7,14}$/.test(legacy)) return legacy;
    throw new ValidationError("phone", "Numéro de téléphone invalide.");
  }

  const number = input.startsWith("00") ? "+" + input.slice(2)
    : country === defaultCountry && /^2250\d{9}$/.test(input) ? "+" + input : input;
  const parsed = parsePhoneNumberFromString(number, { defaultCountry: country, extract: false });
  if (!parsed?.isPossible() || !/^\+[1-9]\d{6,14}$/.test(parsed.number)) {
    throw new ValidationError("phone", "Vérifiez le numéro et le pays sélectionné.");
  }
  return parsed.number;
}
