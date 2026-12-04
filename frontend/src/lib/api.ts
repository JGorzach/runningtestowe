export interface User {
  email: string;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const FIELD_NAMES: Record<string, string> = { email: "E-mail", password: "Hasło" };

/** Zamienia odpowiedź błędu FastAPI (tekst albo lista błędów walidacji) na czytelny komunikat. */
function errorMessage(status: number, body: unknown): string {
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    const first = detail[0] as { loc?: string[]; type?: string };
    const field = first.loc?.[first.loc.length - 1] ?? "";
    if (field === "password" && first.type === "string_too_short")
      return "Hasło musi mieć co najmniej 8 znaków.";
    if (field === "email") return "Podaj poprawny adres e-mail.";
    return `${FIELD_NAMES[field] ?? "Dane"}: niepoprawna wartość.`;
  }
  if (status >= 500) return "Błąd serwera. Spróbuj ponownie później.";
  return "Coś poszło nie tak.";
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      credentials: "same-origin",
      ...init,
      headers: { "Content-Type": "application/json", ...init.headers },
    });
  } catch {
    throw new ApiError(0, "Brak połączenia z serwerem.");
  }
  const body = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, errorMessage(response.status, body));
  return body as T;
}

export const api = {
  me: () => request<User | null>("/api/auth/me"),
  register: (email: string, password: string) =>
    request<User>("/api/auth/register", { method: "POST", body: JSON.stringify({ email, password }) }),
  login: (email: string, password: string) =>
    request<User>("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  logout: () => request<null>("/api/auth/logout", { method: "POST" }),
  savedEvents: () => request<string[]>("/api/saved-events"),
  saveEvent: (eventId: string) =>
    request<null>("/api/saved-events", { method: "POST", body: JSON.stringify({ event_id: eventId }) }),
  unsaveEvent: (eventId: string) =>
    request<null>(`/api/saved-events/${encodeURIComponent(eventId)}`, { method: "DELETE" }),
};
