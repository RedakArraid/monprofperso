export type OfferReq = {
  courseId?: number;
  needId?: number | null;
  initials?: string;
  accent?: string;
  name?: string;
  ago?: string;
  subject?: string;
  student?: string;
  slot?: string;
  format?: string;
  frequency?: string | null;
  duration?: string | null;
  startDate?: string | null;
  price?: number;
  netHourly?: number | null;
  isOpportunity?: boolean;
  availabilityWeek?: boolean;
  availabilityWeekend?: boolean;
  availabilityHolidays?: boolean;
  hasCat?: boolean;
  hasDog?: boolean;
  lat?: number | null;
  lng?: number | null;
};

export type OfferMark = "option" | "thinking" | "refused";

export function parseStudent(student?: string) {
  const s = (student || "").trim();
  if (!s) return { name: "—", level: "—", gender: "" };
  const parts = s.split(/·|-/).map((x) => x.trim()).filter(Boolean);
  if (parts.length >= 2) return { name: parts[0], level: parts[1], gender: parts[2] || "" };
  if (/ème|ere|ère|terminale|cm|cp|6e|5e|4e|3e|2nde|1ère/i.test(s)) {
    return { name: "Élève", level: s, gender: "" };
  }
  return { name: s, level: "—", gender: "" };
}

export function formatStart(startDate?: string | null) {
  if (!startDate) return null;
  const d = String(startDate).slice(0, 10);
  const [y, m, day] = d.split("-");
  if (!y || !m || !day) return null;
  return `${day}/${m}/${y}`;
}

export function isOnline(r: OfferReq) {
  return /ligne|online/i.test(r.format || "") || /ligne|online/i.test(r.slot || "") || /ligne|online/i.test(r.name || "");
}
