import { useEffect, useState, type ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { adminApi } from "../../lib/api";

export function RequireAdmin({ children }: { children: ReactNode }) {
  const [state, setState] = useState<"checking" | "allowed" | "denied">("checking");

  useEffect(() => {
    let cancelled = false;
    adminApi
      .me()
      .then(() => !cancelled && setState("allowed"))
      .catch(() => !cancelled && setState("denied"));
    return () => {
      cancelled = true;
    };
  }, []);

  if (state === "checking") {
    return <div className="mx-auto max-w-reading px-4 py-20 text-muted">Memeriksa sesi admin.</div>;
  }
  if (state === "denied") return <Navigate to="/admin/login" replace />;
  return <>{children}</>;
}
