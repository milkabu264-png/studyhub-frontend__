import { Navigate, Outlet } from "react-router-dom";
import useAuth from "../../features/auth/useAuth";

function SessionUnavailable({ retry }: { retry: () => void }) {
  return (
    <div className="auth-loading" role="alert">
      <p>Не удалось проверить сессию. Проверьте подключение.</p>
      <button type="button" onClick={retry}>Повторить</button>
    </div>
  );
}

export function RequireAuth() {
  const { status, retrySession } = useAuth();
  if (status === "loading") return <div className="auth-loading">Загружаем…</div>;
  if (status === "unavailable") return <SessionUnavailable retry={retrySession} />;
  return status === "guest" ? <Navigate to="/login" replace /> : <Outlet />;
}

export function GuestOnly() {
  const { status, retrySession } = useAuth();
  if (status === "loading") return <div className="auth-loading">Загружаем…</div>;
  if (status === "unavailable") return <SessionUnavailable retry={retrySession} />;
  return status === "authenticated" ? <Navigate to="/" replace /> : <Outlet />;
}
