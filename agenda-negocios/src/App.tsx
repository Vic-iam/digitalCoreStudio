import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";

import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute/ProtectedRoute";

function lazyWithRetry<T extends React.ComponentType<any>>(
  componentImport: () => Promise<{ default: T }>
) {
  return lazy(async () => {
    const pageHasBeenReloaded = sessionStorage.getItem("page-reloaded-for-chunk-error");
    try {
      const component = await componentImport();
      sessionStorage.removeItem("page-reloaded-for-chunk-error");
      return component;
    } catch (error) {
      if (!pageHasBeenReloaded) {
        sessionStorage.setItem("page-reloaded-for-chunk-error", "true");
        window.location.reload();
        return new Promise<{ default: T }>(() => {});
      }
      throw error;
    }
  });
}

const Login = lazyWithRetry(() => import("./pages/Login/Login"));
const PublicBusiness = lazyWithRetry(() => import("./pages/PublicBusiness/PublicBusiness"));
const Dashboard = lazyWithRetry(() => import("./pages/Dashboard/Dashboard"));
const Services = lazyWithRetry(() => import("./pages/Services/Services"));
const Clients = lazyWithRetry(() => import("./pages/Clients/Clients"));
const DashboardLayout = lazyWithRetry(() => import("./layouts/DashboardLayout/DashboardLayout"));
const CashRegister = lazyWithRetry(() => import("./pages/CashRegister/CashRegister"));
const Reports = lazyWithRetry(() => import("./pages/Reports/Reports"));
const AdminCreateUser = lazyWithRetry(() => import("./pages/AdminCreateUser/AdminCreateUser"));
const AdminEditBusiness = lazyWithRetry(() => import("./pages/AdminEditBusiness/AdminEditBusiness"));
const Inventory = lazyWithRetry(() => import("./pages/Inventory/Inventory"));
const Appointments = lazyWithRetry(() => import("./pages/Appointments/Appointments"));
const Professionals = lazyWithRetry(() => import("./pages/Professionals/Professionals"));
const ClinicalHistory = lazyWithRetry(() => import("./pages/ClinicalHistory/ClinicalHistory"));

function NavigationLoader() {
  const location = useLocation();
  const previousLocationKey = useRef(location.key);
  const [isNavigating, setIsNavigating] = useState(false);

  useEffect(() => {
    if (previousLocationKey.current === location.key) return;

    previousLocationKey.current = location.key;
    setIsNavigating(true);
    const timeoutId = window.setTimeout(() => setIsNavigating(false), 2000);

    return () => window.clearTimeout(timeoutId);
  }, [location.key]);

  useEffect(() => {
    if (!isNavigating) return;
    const previousOverflow = document.body.style.overflow;
    const previousHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
      document.documentElement.style.overflow = previousHtmlOverflow;
    };
  }, [isNavigating]);

  return isNavigating ? (
    <>
      <div className="navigation-loader" aria-hidden="true" />
      <div className="navigation-overlay" role="status" aria-label="Cargando página">
        <span className="route-loading-spinner" aria-hidden="true" />
        Cargando...
      </div>
    </>
  ) : null;
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <NavigationLoader />
        <Suspense
          fallback={
            <main className="route-loading" aria-live="polite">
              <span className="route-loading-spinner" aria-hidden="true" />
              Cargando...
            </main>
          }
        >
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

                <Route path="/historial-clinico" element={<ClinicalHistory />} />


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
