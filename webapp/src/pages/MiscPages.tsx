import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  AppShell,
  OfflineBanner,
  Empty,
  PageStack,
  PageGrid,
  ContentCard,
  SectionHeading,
  InfoRow,
  DocLink,
} from "@/components/layout";
import { Button } from "@/components/ui/button";
import { api, apiBase } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fallback } from "@/lib/fallback";
import { fcfa } from "@/lib/utils";
import { useLive } from "@/hooks/useLive";
import { useMemo, useState } from "react";
import { useCapabilities } from "@/lib/capabilities";

export function NotificationsPage() {
  const { data, offline, reload } = useLive<typeof fallback.notifications>(
    "/api/notifications",
    fallback.notifications,
  );
  return (
    <AppShell title="Notifications" back="/compte" active="compte">
      {offline ? <OfflineBanner onRetry={() => void reload()} /> : null}
      {!data.length ? (
        <Empty>Aucune notification n&apos;est disponible</Empty>
      ) : (
        <ContentCard>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <SectionHeading className="mb-0">Mes notifications</SectionHeading>
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                await api("/api/notifications/read", { method: "POST", body: {} });
                void reload();
              }}
            >
              Tout lire
            </Button>
          </div>
          <div className="grid gap-0 divide-y divide-[#eee] md:grid-cols-2 md:gap-x-8 md:divide-y-0">
            {data.map((n, i) => (
              <div key={i} className="flex gap-3 border-b border-[#eee] py-3 md:border-b md:py-3">
                <span className={n.unread ? "text-primary" : "text-[#ccc]"}>●</span>
                <div>
                  <div className="text-[15px] text-[#333]">{n.text}</div>
                  <div className="text-sm text-[#888]">{n.time_ago}</div>
                </div>
              </div>
            ))}
          </div>
        </ContentCard>
      )}
    </AppShell>
  );
}

export function WalletPage() {
  const { data, offline, reload } = useLive<{
    accounts: { provider?: string; number?: string; label?: string }[];
    transactions: { title?: string; label?: string; amount?: number; subtitle?: string }[];
  }>("/api/wallet", fallback.wallet);
  const empty = !(data.accounts || []).length && !(data.transactions || []).length;
  return (
    <AppShell title="Portefeuille" back="/compte" active="compte">
      {offline ? <OfflineBanner onRetry={() => void reload()} /> : null}
      {empty ? (
        <Empty>Aucune transaction n&apos;est disponible</Empty>
      ) : (
        <PageGrid cols={2}>
          {(data.accounts || []).map((a, i) => (
            <ContentCard key={i}>
              <SectionHeading>{a.label || a.provider || "Compte"}</SectionHeading>
              <p className="text-[15px] text-[#444]">{a.number}</p>
            </ContentCard>
          ))}
          <ContentCard className={(data.accounts || []).length ? "sm:col-span-2" : undefined}>
            <SectionHeading>Transactions</SectionHeading>
            <div className="grid gap-0 md:grid-cols-2 md:gap-x-8">
              {(data.transactions || []).map((t, i) => (
                <div key={i} className="flex justify-between gap-3 border-b border-[#eee] py-3">
                  <div>
                    <div className="text-[15px] font-medium text-[#333]">{t.title || t.label}</div>
                    <div className="text-sm text-[#888]">{t.subtitle}</div>
                  </div>
                  <strong className="text-primary">{fcfa(t.amount)} F</strong>
                </div>
              ))}
            </div>
          </ContentCard>
        </PageGrid>
      )}
    </AppShell>
  );
}

export function GroupsPage() {
  const [sp] = useSearchParams();
  const kind = sp.get("kind");
  const { data, offline, reload } = useLive<typeof fallback.groups>(
    `/api/groups${kind ? `?kind=${encodeURIComponent(kind)}` : ""}`,
    [],
  );
  return (
    <AppShell title="Cours en groupe" active="accueil">
      {offline ? <OfflineBanner onRetry={() => void reload()} /> : null}
      <div className="mb-4">
        <ContentCard>
          <SectionHeading>Filtres</SectionHeading>
          <div className="flex flex-wrap gap-4 text-[15px]">
            <Link to="/groupes" className={!kind ? "font-bold text-welcome" : "link-green"}>
              Tous
            </Link>
            <Link to="/groupes?kind=stage" className={kind === "stage" ? "font-bold text-welcome" : "link-green"}>
              Vacances
            </Link>
          </div>
        </ContentCard>
      </div>
      {!data.length ? (
        <Empty>Aucun groupe n&apos;a été trouvé</Empty>
      ) : (
        <PageGrid>
          {data.map((g) => (
            <Link key={g.id} to={`/groupes/${g.id}`} className="block h-full">
              <ContentCard className="transition hover:shadow-md">
                <SectionHeading className="mb-1">{g.title}</SectionHeading>
                <p className="text-[15px] text-[#555]">
                  {g.detail || g.teacher_name} · {fcfa(g.price)} F
                </p>
              </ContentCard>
            </Link>
          ))}
        </PageGrid>
      )}
    </AppShell>
  );
}

export function GroupDetailPage() {
  const { id } = useParams();
  const { data, offline, reload } = useLive<((typeof fallback.groups)[0] & { program?: string[]; places_left?: number; subscription_plan_id?: number }) | null>(
    id ? `/api/groups/${id}` : null,
    null,
  );
  if (!data) {
    return (
      <AppShell title="Groupe" back="/groupes" active="accueil">
        <Empty>Aucun groupe n&apos;a été trouvé</Empty>
      </AppShell>
    );
  }
  return (
    <AppShell title="Détail groupe" back="/groupes" active="accueil">
      {offline ? <OfflineBanner onRetry={() => void reload()} /> : null}
      <PageStack narrow>
        <ContentCard>
          <SectionHeading>{data.title}</SectionHeading>
          <p className="text-[15px] text-[#555]">{data.detail}</p>
          <p className="mt-3 text-lg font-bold text-primary">{fcfa(data.price)} F</p>
          {data.places_left !== undefined ? <p className="mt-2">{data.places_left} place(s) disponible(s)</p> : null}
          {data.program?.length ? <ul className="mt-3 list-disc pl-5">{data.program.map((line, index) => <li key={index}>{line}</li>)}</ul> : null}
          {data.subscription_plan_id ? <p className="mt-3">Inclus dans une <Link className="link-green" to="/abonnement">formule d’abonnement</Link>.</p> : null}
          <CommerceCheckout type="group" productId={data.id} amount={data.price} />
        </ContentCard>
      </PageStack>
    </AppShell>
  );
}

type Plan = { id: number; name: string; detail: string; price: number; duration_days: number };
type Order = {
  id: string; groupId: number | null; planId: number | null; title: string; amount: number;
  status: "pending" | "confirmed" | "review" | "expired"; provider: "paystack" | "pispi" | null;
  checkoutUrl: string | null; deliveryNotes: string | null; requestSent: boolean; validUntil: string | null;
};
const orderLabels = { pending: "Paiement en attente", confirmed: "Confirmée", review: "Paiement reçu, commande en cours de traitement", expired: "Réservation expirée" };

function CommerceCheckout({ type, productId, amount }: { type: "group" | "subscription"; productId: number; amount: number }) {
  const { capabilities } = useCapabilities();
  const { user } = useAuth();
  const navigate = useNavigate();
  const existing = useLive<Order[]>("/api/commerce/orders", []);
  const order = existing.data.find((entry) =>
    (type === "group" ? entry.groupId : entry.planId) === productId
    && (entry.status === "pending" || entry.status === "review" || (entry.status === "confirmed"
      && (type === "group" || Boolean(entry.validUntil && new Date(entry.validUntil) > new Date())))));
  const [provider, setProvider] = useState<"paystack" | "pispi">(capabilities.paystackCheckout ? "paystack" : "pispi");
  const [payer, setPayer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const canStart = capabilities.serviceOpen && (user?.role === "student" || user?.role === "parent");
  const payments = capabilities.paystackCheckout || capabilities.piSpiCheckout;

  async function start() {
    if (!canStart || busy) return;
    setBusy(true);
    setError("");
    try {
      const details = amount === 0 ? {} : provider === "pispi" ? { provider, payerAlias: payer } : { provider, email: payer };
      const order = await api<Order>("/api/commerce/orders", { method: "POST", body: { type, productId, ...details } });
      navigate("/commande/" + order.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Commande indisponible.");
      await existing.reload();
    } finally {
      setBusy(false);
    }
  }

  if (order && (order.status !== "pending" || order.requestSent)) return <Link className="link-green mt-3 block" to={"/commande/" + order.id}>Voir ma commande</Link>;
  if (!canStart) return null;
  if (amount > 0 && !payments) return <p className="mt-3">Paiement temporairement indisponible.</p>;
  return (
    <form className="mt-4 grid gap-3" onSubmit={(event) => { event.preventDefault(); void start(); }}>
      {error ? <p role="alert">{error}</p> : null}
      {amount > 0 ? (
        <>
          <label className="grid gap-1">Moyen de paiement
            <select className="rounded border p-2" value={provider} disabled={busy} onChange={(event) => {
              setProvider(event.target.value === "pispi" ? "pispi" : "paystack"); setPayer("");
            }}>
              {capabilities.paystackCheckout ? <option value="paystack">Paystack</option> : null}
              {capabilities.piSpiCheckout ? <option value="pispi">PI-SPI</option> : null}
            </select>
          </label>
          <label className="grid gap-1">{provider === "pispi" ? "Alias PI-SPI dans votre application de paiement" : "Adresse e-mail de paiement"}
            <input className="rounded border p-2" value={payer} disabled={busy} required maxLength={provider === "pispi" ? 36 : 254}
              type={provider === "pispi" ? "text" : "email"} onChange={(event) => setPayer(event.target.value)} />
          </label>
        </>
      ) : null}
      <Button type="submit" disabled={busy}>{amount > 0 ? "Préparer le paiement" : "S’inscrire gratuitement"}</Button>
      {order ? <Link className="link-green" to={"/commande/" + order.id}>Consulter la commande en cours</Link> : null}
    </form>
  );
}

export function CommerceOrderPage() {
  const { id } = useParams();
  const order = useLive<Order | null>(id ? "/api/commerce/orders/" + id : null, null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function verify() {
    if (!id || busy) return;
    setBusy(true);
    setError("");
    try {
      order.setData(await api<Order>("/api/commerce/orders/" + id + "/refresh", { method: "POST" }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Vérification indisponible.");
    } finally {
      setBusy(false);
    }
  }
  const current = order.data;
  return <AppShell title="Commande" back={current?.groupId ? "/groupes/" + current.groupId : "/abonnement"} active="compte">
    <PageStack narrow>
      {order.loading && !current ? <p>Chargement…</p> : null}
      {order.offline ? <OfflineBanner onRetry={() => void order.reload()} /> : null}
      {error ? <p role="alert">{error}</p> : null}
      {current ? <ContentCard>
        <SectionHeading>{current.title}</SectionHeading>
        <InfoRow label="État">{orderLabels[current.status]}</InfoRow>
        <InfoRow label="Montant">{fcfa(current.amount)} F CFA</InfoRow>
        {current.deliveryNotes ? <p className="my-3 whitespace-pre-wrap">{current.deliveryNotes}</p> : null}
        {current.validUntil ? <InfoRow label="Fin de validité">{new Date(current.validUntil).toLocaleDateString("fr-CI")}</InfoRow> : null}
        {current.status === "pending" && current.checkoutUrl ?
          <a className="link-green mt-3 block" href={current.checkoutUrl}>Ouvrir le paiement Paystack</a> : null}
        {current.status === "pending" && current.provider === "pispi" && current.requestSent ?
          <p className="mt-3">Ouvrez l’application liée à votre alias PI-SPI et confirmez la demande de Mon Prof Perso.</p> : null}
        {(current.status === "pending" || current.status === "expired") && current.amount > 0 ?
          <Button className="mt-3" disabled={busy} onClick={() => void verify()}>Vérifier le paiement</Button> : null}
      </ContentCard> : null}
    </PageStack>
  </AppShell>;
}

export function CommerceOrdersPage() {
  const { data, offline, loading, reload } = useLive<Order[]>("/api/commerce/orders", []);
  return <AppShell title="Mes commandes" back="/compte" active="compte">
    {offline ? <OfflineBanner onRetry={() => void reload()} /> : null}
    {!loading && !offline && !data.length ? <Empty>Aucune commande enregistrée.</Empty> : null}
    <PageGrid>{data.map((order) => <Link key={order.id} to={"/commande/" + order.id}><ContentCard>
      <SectionHeading>{order.title}</SectionHeading>
      <InfoRow label="État">{orderLabels[order.status]}</InfoRow>
    </ContentCard></Link>)}</PageGrid>
  </AppShell>;
}

export function SubscriptionPage() {
  const plans = useLive<Plan[]>("/api/subscription/plans", []);
  const mine = useLive<{ plan?: string; validUntil?: string } | null>("/api/subscription/mine", null);
  return (
    <AppShell title="Abonnement" back="/compte" active="compte">
      {plans.offline ? <OfflineBanner onRetry={() => void plans.reload()} /> : null}
      {!plans.loading && !plans.offline && !plans.data.length ? <Empty>Aucune formule proposée actuellement.</Empty> : null}
      <PageGrid>
        {mine.data?.plan ? (
          <ContentCard className="sm:col-span-2 xl:col-span-3">
            <SectionHeading>Votre formule</SectionHeading>
            <p>{mine.data.plan}</p>
            {mine.data.validUntil ? <p>Valable jusqu’au {new Date(mine.data.validUntil).toLocaleDateString("fr-CI")}</p> : null}
          </ContentCard>
        ) : null}
        {plans.data.map((p) => (
          <ContentCard key={p.id}>
            <SectionHeading>{p.name}</SectionHeading>
            <p>{p.detail}</p>
            <p className="mt-2 font-semibold text-primary">{fcfa(p.price)} F CFA pour {p.duration_days} jours</p>
            <p className="text-sm">Paiement unique pour cette période.</p>
            <CommerceCheckout type="subscription" productId={p.id} amount={p.price} />
          </ContentCard>
        ))}
      </PageGrid>
    </AppShell>
  );
}

type Referral = { code: string; referred: number; redeemed: boolean };

export function ReferralPage() {
  const { capabilities } = useCapabilities();
  const { data, offline, reload } = useLive<Referral>("/api/referral", { code: "", referred: 0, redeemed: false });
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const canWrite = capabilities.serviceOpen && !offline && !busy;

  async function update(action: "code" | "redeem") {
    setBusy(true);
    setNotice("");
    try {
      await api("/api/referral/" + action, { method: "POST", body: action === "redeem" ? { code } : undefined });
      if (action === "redeem") setCode("");
      await reload();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Parrainage indisponible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell title="Parrainage" back="/compte" active="compte">
      {offline ? <OfflineBanner onRetry={() => void reload()} /> : null}
      {notice ? <p role="status">{notice}</p> : null}
      <PageGrid cols={2}>
        <ContentCard>
          <SectionHeading>Votre code</SectionHeading>
          {data.code ? (
            <>
              <p className="break-all font-display text-xl font-bold text-primary">{data.code}</p>
              <Button variant="outline" onClick={() => void navigator.clipboard.writeText(data.code).then(
                () => setNotice("Code copié."), () => setNotice("Sélectionnez le code pour le copier."),
              )}>Copier le code</Button>
            </>
          ) : <Button disabled={!canWrite} onClick={() => void update("code")}>Créer mon code</Button>}
          <InfoRow label="Comptes parrainés">{data.referred}</InfoRow>
        </ContentCard>
        <ContentCard>
          <SectionHeading>Code reçu</SectionHeading>
          {data.redeemed ? <p>Un code est associé à votre compte.</p> : (
            <form className="grid gap-3" onSubmit={(event) => { event.preventDefault(); void update("redeem"); }}>
              <label htmlFor="referral-code">Code de parrainage</label>
              <input id="referral-code" className="rounded border p-2" value={code} maxLength={16}
                autoComplete="off" autoCapitalize="characters" disabled={!canWrite}
                onChange={(event) => setCode(event.target.value.toUpperCase())} />
              <Button type="submit" disabled={!canWrite || !/^[0-9A-F]{16}$/.test(code)}>Utiliser ce code</Button>
            </form>
          )}
        </ContentCard>
      </PageGrid>
    </AppShell>
  );
}

export function ResourcesPage() {
  const { isTeacher } = useAuth();
  const { data, offline, reload } = useLive<typeof fallback.resources>("/api/resources", fallback.resources);
  const grouped = useMemo(() => {
    const map = new Map<string, typeof data>();
    for (const r of data) {
      const key = r.level || "Autres";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(r);
    }
    return [...map.entries()];
  }, [data]);

  return (
    <AppShell title={isTeacher ? "Mes documents" : "Ressources"} active="ressources">
      {offline ? <OfflineBanner onRetry={() => void reload()} /> : null}
      {!data.length ? (
        <Empty>Aucun document n&apos;est disponible</Empty>
      ) : (
        <div className="space-y-5">
          <ContentCard>
            <SectionHeading>Documents utiles</SectionHeading>
            <ul className="grid list-disc gap-1 pl-5 marker:text-primary sm:grid-cols-2 xl:grid-cols-3">
              {data.slice(0, 6).map((r) => (
                <li key={`top-${r.id}`}>
                  <a href={`${apiBase()}/api/files/${r.id}`} className="link-green text-[15px]" target="_blank" rel="noreferrer">
                    {r.title}
                  </a>
                </li>
              ))}
            </ul>
          </ContentCard>
          <PageGrid>
            {grouped.map(([level, items]) => (
              <ContentCard key={level}>
                <h3 className="mb-3 text-[15px] font-bold text-[#333]">{level}</h3>
                <ul className="list-none space-y-1 pl-1">
                  {items.map((r) => (
                    <li key={r.id} className="flex gap-2">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 bg-primary" />
                      <a
                        href={`${apiBase()}/api/files/${r.id}`}
                        className="link-green text-[15px]"
                        target="_blank"
                        rel="noreferrer"
                      >
                        {r.title}
                        <span className="text-[#888] no-underline"> — {r.type}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </ContentCard>
            ))}
          </PageGrid>
        </div>
      )}
    </AppShell>
  );
}

export function ContactsPage() {
  const { isTeacher } = useAuth();
  const { data, offline, reload } = useLive<Record<string, string>>("/api/settings", {});
  const phone = data.contact_phone;
  const email = data.contact_email;
  return (
    <AppShell title={isTeacher ? "Mes contacts" : "Aide"} active="aide">
      {offline ? <OfflineBanner onRetry={() => void reload()} /> : null}
      <PageGrid cols={2}>
        <div className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
            <p className="text-[15px] font-semibold text-welcome underline">Mon support&nbsp;:</p>
            <span className="text-[15px] text-[#444]">Abidjan · Côte d&apos;Ivoire</span>
          </div>
          <ContentCard>
            <InfoRow label="Téléphone">
              {phone ? <a href={`tel:${phone.replace(/\s/g, "")}`} className="link-green">
                {phone}
              </a> : "Non renseigné"}
            </InfoRow>
            <InfoRow label="E-mail">
              {email ? <a href={`mailto:${email}`} className="link-green">
                {email}
              </a> : "Non renseigné"}
            </InfoRow>
          </ContentCard>
        </div>
        <ContentCard>
          <SectionHeading>Liens utiles</SectionHeading>
          <DocLink to="/legal">Documents légaux</DocLink>
          <DocLink to="/informations-service.html" external>Informations et règles du service</DocLink>
          <DocLink to="/suppression-compte.html" external>Suppression du compte</DocLink>
          <DocLink to="/ressources">{isTeacher ? "Mes documents" : "Ressources pédagogiques"}</DocLink>
          {data.social_whatsapp ? (
            <DocLink to={data.social_whatsapp} external>
              WhatsApp
            </DocLink>
          ) : null}
          {data.social_facebook ? (
            <DocLink to={data.social_facebook} external>
              Facebook
            </DocLink>
          ) : null}
        </ContentCard>
      </PageGrid>
    </AppShell>
  );
}

export { BookingPage, PaymentPage, PaymentOtpPage, ConfirmationPage } from "./PaymentPages";

export function MockPage({ title, text, active }: { title: string; text: string; active?: string }) {
  return (
    <AppShell title={title} active={active || "compte"}>
      <PageStack narrow>
        <ContentCard>
          <SectionHeading>{title}</SectionHeading>
          <p className="text-[15px] leading-relaxed text-[#555]">{text}</p>
          <p className="mt-3 text-sm text-[#888]">Cette fonctionnalité n’est pas encore disponible. Aucune opération ne sera effectuée.</p>
        </ContentCard>
      </PageStack>
    </AppShell>
  );
}
