import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "./auth-context";

export default function ProtectedRoute() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === "loading") return <div className="admin-screen-state">Checking your session…</div>;
  if (status === "error") return <Navigate to="/admin/login" replace state={{ message: "Your session could not be validated. Please sign in again." }} />;
  if (status !== "authenticated") return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}
