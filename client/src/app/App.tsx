import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Questionnaire } from "../pages/respondent/Questionnaire";
import { AdminLogin } from "../pages/admin/AdminLogin";
import { AdminDashboard } from "../pages/admin/AdminDashboard";
import { AdminResponseDetail } from "../pages/admin/AdminResponseDetail";
import { RequireAdmin } from "../pages/admin/RequireAdmin";

/**
 * Alur responden berada di rute akar dan tidak pernah menautkan ke /admin.
 * Rute admin hanya dapat dicapai dengan mengetik alamatnya langsung.
 */
export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Questionnaire />} />
        <Route path="/admin" element={<Navigate to="/admin/login" replace />} />
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route
          path="/admin/dashboard"
          element={
            <RequireAdmin>
              <AdminDashboard />
            </RequireAdmin>
          }
        />
        <Route
          path="/admin/responses/:sessionId"
          element={
            <RequireAdmin>
              <AdminResponseDetail />
            </RequireAdmin>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
