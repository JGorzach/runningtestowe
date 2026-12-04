import { useEffect, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "./AuthContext";

const inputClass =
  "h-10 w-full rounded-md border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary";

export function AuthDialog() {
  const { authDialog } = useAuth();
  // key: przy przełączeniu logowanie <-> rejestracja formularz startuje od czystego stanu
  return authDialog ? <AuthForm key={authDialog} mode={authDialog} /> : null;
}

function AuthForm({ mode }: { mode: "login" | "register" }) {
  const { openAuthDialog, closeAuthDialog, login, register } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeAuthDialog();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeAuthDialog]);

  const isRegister = mode === "register";

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (isRegister && password.length < 8) return setError("Hasło musi mieć co najmniej 8 znaków.");
    if (isRegister && password !== password2) return setError("Hasła nie są takie same.");
    setSubmitting(true);
    try {
      await (isRegister ? register(email.trim(), password) : login(email.trim(), password));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Coś poszło nie tak.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && closeAuthDialog()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-title"
        className="w-full max-w-sm rounded-lg border bg-card p-6 shadow-lg"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 id="auth-title" className="text-lg font-semibold">
            {isRegister ? "Załóż konto" : "Zaloguj się"}
          </h2>
          <button
            type="button"
            aria-label="Zamknij"
            className="rounded p-1 text-muted-foreground hover:bg-muted"
            onClick={closeAuthDialog}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form className="space-y-3" onSubmit={onSubmit} noValidate>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">E-mail</span>
            <input
              autoFocus
              type="email"
              autoComplete="email"
              required
              className={inputClass}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <div className="space-y-1 text-sm">
            <label className="block space-y-1">
              <span className="font-medium">Hasło</span>
              <input
                type="password"
                autoComplete={isRegister ? "new-password" : "current-password"}
                required
                minLength={isRegister ? 8 : undefined}
                aria-describedby={isRegister ? "password-hint" : undefined}
                className={inputClass}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            {isRegister && (
              <p id="password-hint" className="text-xs text-muted-foreground">
                Co najmniej 8 znaków.
              </p>
            )}
          </div>
          {isRegister && (
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Powtórz hasło</span>
              <input
                type="password"
                autoComplete="new-password"
                required
                className={inputClass}
                value={password2}
                onChange={(e) => setPassword2(e.target.value)}
              />
            </label>
          )}

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? "Proszę czekać…" : isRegister ? "Załóż konto" : "Zaloguj się"}
          </Button>
        </form>

        <p className="mt-4 text-center text-sm text-muted-foreground">
          {isRegister ? "Masz już konto? " : "Nie masz konta? "}
          <button
            type="button"
            className="font-medium text-primary underline-offset-4 hover:underline"
            onClick={() => openAuthDialog(isRegister ? "login" : "register")}
          >
            {isRegister ? "Zaloguj się" : "Załóż konto"}
          </button>
        </p>
      </div>
    </div>
  );
}
