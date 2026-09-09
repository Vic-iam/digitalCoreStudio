import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";

import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute/ProtectedRoute";

const Login = lazy(() => import("./pages/Login/Login"));
const PublicBusiness = lazy(() => import("./pages/PublicBusiness/PublicBusiness"));
const Dashboard = lazy(() => import("./pages/Dashboard/Dashboard"));
const Services = lazy(() => import("./pages/Services/Services"));
const Clients = lazy(() => import("./pages/Clients/Clients"));
const DashboardLayout = lazy(() => import("./layouts/DashboardLayout/DashboardLayout"));
const CashRegister = lazy(() => import("./pages/CashRegister/CashRegister"));
const Reports = lazy(() => import("./pages/Reports/Reports"));
const AdminCreateUser = lazy(() => import("./pages/AdminCreateUser/AdminCreateUser"));
const AdminEditBusiness = lazy(() => import("./pages/AdminEditBusiness/AdminEditBusiness"));
const Inventory = lazy(() => import("./pages/Inventory/Inventory"));
const Appointments = lazy(() => import("./pages/Appointments/Appointments"));
const Professionals = lazy(() => import("./pages/Professionals/Professionals"));

function NavigationLoader() {
  const location = useLocation();
  const previousLocationKey = useRef(location.key);
  const [isNavigating, setIsNavigating] = useState(false);

  useEffect(() => {
    if (previousLocationKey.current === location.key) return;

    previousLocationKey.current = location.key;
    setIsNavigating(true);
    const timeoutId = window.setTimeout(() => setIsNavigating(false), 700);

    return () => window.clearTimeout(timeoutId);
  }, [location.key]);

  return isNavigating ? (
    <div className="navigation-loader" role="status" aria-label="Cargando sesión" />
  ) : null;
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense
          fallback={
            <main className="route-loading" aria-live="polite">
              <span className="route-loading-spinner" aria-hidden="true" />
              Cargando...
            </main>
          }
        >
          <NavigationLoader />
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />

            <Route path="/login" element={<Login />} />
            <Route path="/publicidad" element={<PublicBusiness />} />
            <Route path="/publicidad/:businessSlug" element={<PublicBusiness />} />

            <Route element={<ProtectedRoute />}>
              <Route path="/admin/crear-negocio" element={<AdminCreateUser />} />
              <Route path="/admin/editar-negocio" element={<AdminEditBusiness />} />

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
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
