import { useEffect, useState, type FormEvent } from "react";
import { ContentCard, SectionHeading } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useLive } from "@/hooks/useLive";
import { api } from "@/lib/api";
import { courseDate } from "@/lib/operations";

type CourseMessage = { id: number; body: string; mine: boolean; sentAt: string };
type MessagePage = { messages: CourseMessage[]; nextBefore: number | null; canSend: boolean };

export function CourseMessages({ courseId, serviceOpen }: { courseId: string; serviceOpen: boolean }) {
  const path = `/api/courses/${courseId}/messages`;
  const { data, reload, loading, error } = useLive<MessagePage | null>(path, null);
  const [older, setOlder] = useState<MessagePage | null>(null);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [attempt, setAttempt] = useState<{ body: string; idempotencyKey: string } | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void reload();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [reload]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = body.trim();
    if (!text || busy || !serviceOpen || !data?.canSend) return;
    const request = attempt?.body === text ? attempt : { body: text, idempotencyKey: crypto.randomUUID() };
    setAttempt(request);
    setBusy(true);
    setFailure("");
    try {
      await api(path, { method: "POST", body: request });
      setBody("");
      setAttempt(null);
      await reload();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Impossible d’envoyer le message.");
    } finally { setBusy(false); }
  }

  const cursor = older ? older.nextBefore : data?.nextBefore;
  const messages = [...new Map([...(older?.messages ?? []), ...(data?.messages ?? [])].map(item => [item.id, item])).values()]
    .sort((a, b) => a.id - b.id);

  async function loadOlder() {
    if (!cursor || busy) return;
    setBusy(true);
    setFailure("");
    try {
      const page = await api<MessagePage>(`${path}?before=${cursor}`);
      setOlder({ ...page, messages: [...page.messages, ...(older?.messages ?? [])] });
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Chargement des anciens messages impossible.");
    } finally { setBusy(false); }
  }

  return <ContentCard>
    <div className="flex items-start justify-between gap-4">
      <SectionHeading>Conversation du cours</SectionHeading>
      <Button variant="outline" size="sm" onClick={() => void reload()} disabled={loading}>Actualiser</Button>
    </div>
    {error || failure ? <p className="mb-2 text-sm text-destructive" role="alert">{failure || error}</p> : null}
    {cursor ? <Button variant="outline" size="sm" onClick={() => void loadOlder()} disabled={busy}>Messages précédents</Button> : null}
    <ol className="my-3 max-h-96 space-y-3 overflow-y-auto">
      {messages.map(message => <li key={message.id} className="rounded-lg border p-3">
        <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
          <strong>{message.mine ? "Vous" : "Autre participant"}</strong><time dateTime={message.sentAt}>{courseDate(message.sentAt)}</time>
        </div>
        <p className="mt-1 whitespace-pre-wrap break-words text-sm">{message.body}</p>
      </li>)}
    </ol>
    {data && !messages.length ? <p className="mb-3 text-sm text-muted-foreground">La conversation est vide.</p> : null}
    {data?.canSend && serviceOpen ? <form onSubmit={send} className="space-y-2">
      <Label htmlFor="course-message">Votre message</Label>
      <Textarea id="course-message" value={body} onChange={event => setBody(event.target.value)} maxLength={2000} required disabled={busy} />
      <Button type="submit" disabled={busy || !body.trim()}>{busy ? "En cours…" : "Envoyer"}</Button>
    </form> : data ? <p className="text-sm text-muted-foreground">Conversation en lecture seule.</p> : null}
  </ContentCard>;
}
