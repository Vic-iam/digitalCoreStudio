import { BrowserRouter, Navigate, Route, Routes } from "react-router";

import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute/ProtectedRoute";

import Login from "./pages/Login/Login";
import Dashboard from "./pages/Dashboard/Dashboard";
import Services from "./pages/Services/Services";
import Clients from "./pages/Clients/Clients";
import DashboardLayout from "./layouts/DashboardLayout/DashboardLayout";
import ForgotPassword from "./pages/ForgotPassword/ForgotPassword";
import ResetPassword from "./pages/ResetPassword/ResetPassword";
import CashRegister from "./pages/CashRegister/CashRegister";
import Reports from "./pages/Reports/Reports";
import AdminCreateUser from "./pages/AdminCreateUser/AdminCreateUser";
import Inventory from "./pages/Inventory/Inventory";
import Appointments from "./pages/Appointments/Appointments";
import Professionals from "./pages/Professionals/Professionals.tsx";
import PublicBusiness from "./pages/PublicBusiness/PublicBusiness";

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />

          <Route path="/login" element={<Login />} />
          <Route path="/recuperar-contrasena" element={<ForgotPassword />} />
          <Route path="/restablecer-contrasena" element={<ResetPassword />} />
          <Route path="/publicidad" element={<PublicBusiness />} />
          <Route path="/publicidad/:businessSlug" element={<PublicBusiness />} />

          <Route element={<ProtectedRoute />}>
            <Route path="/admin/crear-negocio" element={<AdminCreateUser />} />

            <Route element={<DashboardLayout />}>
              <Route path="/dashboard" element={<Dashboard />} />

              <Route path="/turnos" element={<Appointments />} />

              <Route path="/caja" element={<CashRegister />} />

              <Route path="/reportes" element={<Reports />} />
            
              <Route path="/profesionales" element={<Professionals />} />

              <Route path="/servicios" element={<Services />} />

              <Route path="/inventario" element={<Inventory />} />

              <Route path="/clientes" element={<Clients />} />


            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
