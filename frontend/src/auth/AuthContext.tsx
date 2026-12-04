import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, type User } from "@/lib/api";

interface AuthState {
  user: User | null;
  /** true, dopóki nie wiadomo, czy użytkownik jest zalogowany */
  loading: boolean;
  savedIds: Set<string>;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  toggleSaved: (eventId: string) => Promise<void>;
  /** otwiera okno logowania (np. po kliknięciu "Zapisz" bez konta) */
  authDialog: "login" | "register" | null;
  openAuthDialog: (mode: "login" | "register") => void;
  closeAuthDialog: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [authDialog, setAuthDialog] = useState<"login" | "register" | null>(null);

  const loadSaved = useCallback(async () => {
    setSavedIds(new Set(await api.savedEvents()));
  }, []);

  useEffect(() => {
    api
      .me()
      .then(async (me) => {
        setUser(me);
        if (me) await loadSaved();
      })
      .catch(() => setUser(null)) // backend niedostępny – strona działa bez kont
      .finally(() => setLoading(false));
  }, [loadSaved]);

  const login = useCallback(
    async (email: string, password: string) => {
      setUser(await api.login(email, password));
      await loadSaved();
      setAuthDialog(null);
    },
    [loadSaved]
  );

  const register = useCallback(async (email: string, password: string) => {
    setUser(await api.register(email, password));
    setSavedIds(new Set());
    setAuthDialog(null);
  }, []);

  const closeAuthDialog = useCallback(() => setAuthDialog(null), []);

  const logout = useCallback(async () => {
    await api.logout().catch(() => undefined);
    setUser(null);
    setSavedIds(new Set());
  }, []);

  const toggleSaved = useCallback(
    async (eventId: string) => {
      const wasSaved = savedIds.has(eventId);
      // optymistycznie, z wycofaniem przy błędzie
      setSavedIds((prev) => {
        const next = new Set(prev);
        if (wasSaved) next.delete(eventId);
        else next.add(eventId);
        return next;
      });
      try {
        if (wasSaved) await api.unsaveEvent(eventId);
        else await api.saveEvent(eventId);
      } catch (err) {
        setSavedIds((prev) => {
          const next = new Set(prev);
          if (wasSaved) next.add(eventId);
          else next.delete(eventId);
          return next;
        });
        throw err;
      }
    },
    [savedIds]
  );

  const value = useMemo<AuthState>(
    () => ({
      user,
      loading,
      savedIds,
      login,
      register,
      logout,
      toggleSaved,
      authDialog,
      openAuthDialog: setAuthDialog,
      closeAuthDialog,
    }),
    [user, loading, savedIds, login, register, logout, toggleSaved, authDialog, closeAuthDialog]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth musi być użyte wewnątrz <AuthProvider>");
  return ctx;
}
