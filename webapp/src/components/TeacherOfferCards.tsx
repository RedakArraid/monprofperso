import {
  Briefcase,
  Cat,
  Clock,
  Dog,
  GraduationCap,
  MapPin,
  UserRound,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { fcfa } from "@/lib/utils";
import { distanceKmFromHome } from "@/lib/geography";
import { parseStudent, formatStart, isOnline, type OfferReq, type OfferMark } from "@/lib/teacher-offers";

export function OfferCard({
  r,
  onConsult,
  home,
  selected,
  cardRef,
  onSelect,
  mark,
}: {
  r: OfferReq;
  onConsult: () => void;
  home?: [number, number] | null;
  selected?: boolean;
  cardRef?: (el: HTMLElement | null) => void;
  onSelect?: () => void;
  mark?: OfferMark | null;
}) {
  const place = (r.name || r.slot || "Localisation à préciser").replace(/,?\s*Côte d'Ivoire/i, "").trim();
  const title = place.toUpperCase() || "LOCALISATION À PRÉCISER";
  const dist = distanceKmFromHome(r.slot || r.name || place, home, r.lat, r.lng);
  const { name: pupil, level, gender } = parseStudent(r.student);
  const freq =
    [r.frequency, r.duration].filter(Boolean).join(" - ") ||
    (isOnline(r) ? "En ligne" : "À domicile");
  const pay =
    r.isOpportunity && r.netHourly != null
      ? `${fcfa(r.netHourly)} F/h net${r.price != null ? ` · ${fcfa(r.price)} F/séance` : ""}`
      : r.price != null
        ? `${fcfa(r.price)} F`
        : "—";
  const start = formatStart(r.startDate);
  const ref = `Réf. ${2000 + Number(r.needId || r.courseId || 0)}`;
  const badges = [
    r.availabilityWeek !== false ? "SE" : null,
    r.availabilityWeekend ? "WE" : null,
    r.availabilityHolidays ? "VS" : null,
  ].filter(Boolean) as string[];
  const markLabel =
    mark === "option" ? "Option" : mark === "thinking" ? "En réflexion" : mark === "refused" ? "Refusée" : null;

  return (
    <article
      ref={cardRef}
      onClick={onSelect}
      className={`cursor-pointer rounded-xl border bg-white p-4 shadow-[0_1px_3px_rgba(0,0,0,0.06)] transition-shadow ${
        selected
          ? "border-primary ring-2 ring-primary/30 shadow-[0_2px_8px_rgba(14,90,67,0.18)]"
          : "border-[#e8e8e8] hover:border-primary/40"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-[15px] font-bold uppercase tracking-wide text-[#222]">{title}</h3>
        {dist != null ? (
          <div className="flex shrink-0 items-center gap-1 text-[12px] text-[#666]">
            <span>{dist.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} km</span>
            <MapPin className="h-3.5 w-3.5 text-primary" />
          </div>
        ) : (
          <div className="flex shrink-0 items-center gap-1 text-[12px] text-[#666]">
            <span>CI</span>
            <MapPin className="h-3.5 w-3.5 text-primary" />
          </div>
        )}
      </div>

      <div className="mt-3 space-y-1.5 text-[13px] text-[#333]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <Briefcase className="h-3.5 w-3.5 text-[#888]" />
            {r.subject || "—"}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <GraduationCap className="h-3.5 w-3.5 text-[#888]" />
            {level !== "—" ? level : pupil}
          </span>
          {gender || (pupil !== "Élève" && level !== "—") ? (
            <span className="inline-flex items-center gap-1.5">
              <UserRound className="h-3.5 w-3.5 text-[#888]" />
              {gender || pupil}
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-[#888]" />
            {freq}
          </span>
          <span className="font-bold text-[#222]">{pay}</span>
        </div>
      </div>

      {badges.length ? (
        <div className="mt-2.5 flex gap-1.5">
          {badges.map((b) => (
            <span
              key={b}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-white"
              title={b === "SE" ? "Semaine" : b === "WE" ? "Week-end" : "Vacances scolaires"}
            >
              {b}
            </span>
          ))}
        </div>
      ) : null}

      {start ? <p className="mt-2 text-[12px] text-[#666]">À partir du {start}</p> : null}
      {markLabel ? (
        <p className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-welcome">{markLabel}</p>
      ) : null}

      <div className="mt-3 flex items-end justify-between gap-2 border-t border-[#f0f0f0] pt-3">
        <div>
          {r.hasCat || r.hasDog ? (
            <div className="mb-1.5 flex flex-wrap gap-1.5">
              {r.hasCat ? (
                <span
                  className="inline-flex items-center gap-1 rounded bg-[#4a90d9] px-2 py-0.5 text-[11px] font-semibold text-white"
                  title="Famille avec chat(s)"
                >
                  <Cat className="h-3 w-3" />
                  Chat
                </span>
              ) : null}
              {r.hasDog ? (
                <span
                  className="inline-flex items-center gap-1 rounded bg-[#4a90d9] px-2 py-0.5 text-[11px] font-semibold text-white"
                  title="Famille avec chien(s)"
                >
                  <Dog className="h-3 w-3" />
                  Chien
                </span>
              ) : null}
            </div>
          ) : null}
          <div className="text-[11px] text-[#999]">
            {ref} — {r.ago || "nouveau"}
          </div>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onConsult();
          }}
          className="rounded-md bg-primary px-4 py-2 text-[12px] font-bold uppercase tracking-wide text-white hover:bg-welcome"
        >
          Consulter
        </button>
      </div>
    </article>
  );
}

export function OfferDetailModal({
  r,
  home,
  mark,
  busy,
  onClose,
  onAccept,
  onMark,
}: {
  r: OfferReq;
  home: [number, number] | null;
  mark?: OfferMark | null;
  busy?: boolean;
  onClose: () => void;
  onAccept: () => void;
  onMark: (m: OfferMark) => void;
}) {
  const place = (r.name || r.slot || "Localisation à préciser").replace(/,?\s*Côte d'Ivoire/i, "").trim();
  const dist = distanceKmFromHome(r.slot || r.name || place, home, r.lat, r.lng);
  const { name: pupil, level, gender } = parseStudent(r.student);
  const start = formatStart(r.startDate);
  const pay =
    r.isOpportunity && r.netHourly != null
      ? `${fcfa(r.netHourly)} F/h net`
      : r.price != null
        ? `${fcfa(r.price)} F`
        : "—";

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center" role="dialog" aria-modal>
      <button type="button" className="absolute inset-0 bg-black/40" aria-label="Fermer" onClick={onClose} />
      <div className="relative z-10 max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-welcome">Détail de l&apos;offre</p>
            <h2 className="mt-1 text-xl font-bold uppercase text-[#222]">{place || "Offre"}</h2>
          </div>
          <button type="button" className="rounded-md p-2 text-[#666] hover:bg-[#f5f5f5]" onClick={onClose} aria-label="Fermer">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-2 text-[14px] text-[#333]">
          <p>
            <span className="font-semibold text-welcome">Matière :</span> {r.subject || "—"}
          </p>
          <p>
            <span className="font-semibold text-welcome">Élève :</span>{" "}
            {[pupil, level, gender].filter(Boolean).join(" · ") || "—"}
          </p>
          <p>
            <span className="font-semibold text-welcome">Format :</span> {isOnline(r) ? "En ligne" : "À domicile"}
            {dist != null && !isOnline(r) ? ` · ${dist.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} km` : ""}
          </p>
          <p>
            <span className="font-semibold text-welcome">Rythme :</span>{" "}
            {[r.frequency, r.duration].filter(Boolean).join(" — ") || "—"}
          </p>
          <p>
            <span className="font-semibold text-welcome">Rémunération :</span> {pay}
            {r.isOpportunity && r.price != null ? ` · ${fcfa(r.price)} F / séance` : ""}
          </p>
          {start ? (
            <p>
              <span className="font-semibold text-welcome">Début :</span> à partir du {start}
            </p>
          ) : null}
          <p>
            <span className="font-semibold text-welcome">Disponibilités :</span>{" "}
            {[
              r.availabilityWeek !== false ? "semaine" : null,
              r.availabilityWeekend ? "week-end" : null,
              r.availabilityHolidays ? "vacances" : null,
            ]
              .filter(Boolean)
              .join(", ") || "—"}
          </p>
          {(r.hasCat || r.hasDog) && (
            <p>
              <span className="font-semibold text-welcome">Animaux :</span>{" "}
              {[r.hasCat ? "chat" : null, r.hasDog ? "chien" : null].filter(Boolean).join(", ")}
            </p>
          )}
          {mark ? (
            <p className="rounded-md bg-[#f5f5f5] px-3 py-2 text-sm">
              Statut actuel :{" "}
              <strong>
                {mark === "option" ? "Avec option" : mark === "thinking" ? "En réflexion" : "Refusée"}
              </strong>
            </p>
          ) : null}
        </div>

        <div className="mt-5 space-y-2">
          <Button className="w-full" disabled={busy} onClick={onAccept}>
            Accepter cette offre
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => onMark("option")}
            >
              Enregistrer pour plus tard
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => onMark("thinking")}
            >
              En réflexion
            </Button>
          </div>
          <Button
            type="button"
            variant="outline"
            className="w-full border-red-200 text-red-700 hover:bg-red-50"
            disabled={busy}
            onClick={() => onMark("refused")}
          >
            Refuser / masquer
          </Button>
        </div>
      </div>
    </div>
  );
}
