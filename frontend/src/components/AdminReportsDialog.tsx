import { useEffect, useState } from "react";
import { EyeOff, ExternalLink, RotateCcw, ShieldAlert, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/Modal";
import { api, type ReportedEvent } from "@/lib/api";

interface AdminReportsDialogProps {
  onClose: () => void;
  /** po każdej decyzji – żeby odświeżyć listę wydarzeń na stronie */
  onChanged: (remaining: number) => void;
}

const dateTime = (iso: string) =>
  new Date(iso.endsWith("Z") || iso.includes("+") ? iso : `${iso}Z`).toLocaleString("pl-PL", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

export function AdminReportsDialog({ onClose, onChanged }: AdminReportsDialogProps) {
  const [items, setItems] = useState<ReportedEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    api
      .adminReports()
      .then(setItems)
      .catch((err) => setError(err instanceof Error ? err.message : "Nie udało się pobrać zgłoszeń."));
  }, []);

  const resolve = async (item: ReportedEvent, action: "dismiss" | "hide" | "delete") => {
    if (action === "delete" && !window.confirm(`Usunąć na stałe wydarzenie „${item.title}”?`)) return;
    setBusy(item.event_id);
    setError(null);
    try {
      await api.resolveReport(item.event_id, action);
      const fresh = await api.adminReports();
      setItems(fresh);
      onChanged(fresh.filter((e) => e.reports.length > 0).length);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nie udało się zapisać decyzji.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal title="Zgłoszenia wydarzeń" onClose={onClose} className="max-w-2xl">
      {error && (
        <p role="alert" className="mb-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {items === null && !error && <p className="text-sm text-muted-foreground">Ładowanie…</p>}
      {items?.length === 0 && <p className="text-sm text-muted-foreground">Brak zgłoszeń.</p>}

      <ul className="max-h-[70vh] space-y-4 overflow-y-auto pr-1">
        {items?.map((item) => {
          const personal = item.reports.some((r) => r.reason === "personal_data");
          const isUserEvent = item.event_id.startsWith("u-");
          return (
            <li key={item.event_id} className="space-y-3 rounded-lg border p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <p className="font-medium leading-snug">{item.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {isUserEvent ? `Dodane przez ${item.added_by ?? "?"}` : "Ze scrapera"}
                    {!item.exists && " · wydarzenia już nie ma w danych"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1">
                  {personal && (
                    <Badge variant="destructive">
                      <ShieldAlert className="mr-1 h-3 w-3" />
                      Dane osobowe
                    </Badge>
                  )}
                  {item.hidden && <Badge variant="outline">Ukryte</Badge>}
                </div>
              </div>

              {item.url && (
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 break-all text-sm text-primary underline-offset-2 hover:underline"
                >
                  {item.url}
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                </a>
              )}

              {item.reports.length > 0 ? (
                <ul className="space-y-2 text-sm">
                  {item.reports.map((r, i) => (
                    <li key={i} className="rounded-md bg-muted px-3 py-2">
                      <span className="font-medium">{r.reason_label}</span>
                      <span className="text-xs text-muted-foreground">
                        {" "}
                        · {r.reporter} · {dateTime(r.created_at)}
                      </span>
                      {r.details && <p className="mt-1 whitespace-pre-wrap break-words">{r.details}</p>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted-foreground">Ukryte przez administratora, bez otwartych zgłoszeń.</p>
              )}

              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void resolve(item, "dismiss")}>
                  <RotateCcw className="mr-1 h-4 w-4" />
                  {item.reports.length > 0 ? "Odrzuć zgłoszenia" : "Przywróć"}
                  {item.hidden && item.reports.length > 0 && " i przywróć"}
                </Button>
                {(item.reports.length > 0 || !item.hidden) && (
                  <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void resolve(item, "hide")}>
                    <EyeOff className="mr-1 h-4 w-4" />
                    Ukryj na stałe
                  </Button>
                )}
                {isUserEvent && item.exists && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-destructive"
                    disabled={busy !== null}
                    onClick={() => void resolve(item, "delete")}
                  >
                    <Trash2 className="mr-1 h-4 w-4" />
                    Usuń wydarzenie
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}
