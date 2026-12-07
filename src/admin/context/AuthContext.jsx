import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
import { adminFetch, setCsrfToken, setUnauthorizedHandler } from "../utils/api";
import { navigate } from "../../lib/router";

const AuthContext = createContext(null);
const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message, type = "success") => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-4), { id, message, type }]);
      setTimeout(() => removeToast(id), 4000);
    },
    [removeToast]
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 max-w-sm w-full px-4 sm:px-0 pointer-events-none"
        aria-live="polite"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border px-4 py-3 shadow-lg text-xs font-medium bg-white animate-fade-up ${
              t.type === "error"
                ? "border-red-200 text-red-800"
                : t.type === "info"
                ? "border-slate-200 text-slate-800"
                : "border-emerald-200 text-emerald-800"
            }`}
          >
            {t.type === "error" ? (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            ) : t.type === "info" ? (
              <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            )}
            <span className="flex-1 leading-relaxed">{t.message}</span>
            <button
              onClick={() => removeToast(t.id)}
              className="text-slate-400 hover:text-slate-600 shrink-0"
              aria-label="Dismiss"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const handleUnauthorized = useCallback(() => {
    setUser(null);
    setCsrfToken("");
    if (
      typeof window !== "undefined" &&
      window.location.pathname.startsWith("/admin") &&
      window.location.pathname !== "/admin/login"
    ) {
      navigate("/admin/login", { replace: true });
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(handleUnauthorized);
  }, [handleUnauthorized]);

  const refreshMe = useCallback(async () => {
    try {
      const data = await adminFetch("/auth/me");
      setUser(data.user);
      setCsrfToken(data.csrfToken);
      return data.user;
    } catch {
      setUser(null);
      setCsrfToken("");
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const login = async (email, password) => {
    const data = await adminFetch("/auth/login", {
      method: "POST",
      body: { email, password },
    });
    setCsrfToken(data.csrfToken);
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    try {
      await adminFetch("/auth/logout", { method: "POST" });
    } catch {
      // clear local state regardless
    } finally {
      setUser(null);
      setCsrfToken("");
      navigate("/admin/login", { replace: true });
    }
  };

  return (
    <AuthContext.Provider
      value={{ user, setUser, loading, login, logout, refreshMe }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
