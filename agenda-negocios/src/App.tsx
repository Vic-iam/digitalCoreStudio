import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import {
  Component,
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useLocation } from "react-router";

import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute/ProtectedRoute";

function lazyWithRetry<T extends React.ComponentType<any>>(
  componentImport: () => Promise<{ default: T }>,
) {
  return lazy(async () => {
    const retryKey = "page-reloaded-for-chunk-error";
    try {
      const component = await componentImport();
      sessionStorage.removeItem(retryKey);
      const currentUrl = new URL(window.location.href);
      if (currentUrl.searchParams.has("chunk-retry")) {
        currentUrl.searchParams.delete("chunk-retry");
        window.history.replaceState(window.history.state, "", currentUrl);
      }
      return component;
    } catch (error) {
      const retryUrl = new URL(window.location.href);
      retryUrl.searchParams.set("chunk-retry", String(Date.now()));
      const retryTarget = retryUrl.toString();
      if (sessionStorage.getItem(retryKey) !== window.location.href) {
        sessionStorage.setItem(retryKey, retryTarget);
        window.location.replace(retryTarget);
        return new Promise<{ default: T }>(() => {});
      }
      sessionStorage.removeItem(retryKey);
      throw error;
    }
  });
}

type PageLoadErrorBoundaryState = { error: Error | null };

class PageLoadErrorBoundary extends Component<
  { children: ReactNode },
  PageLoadErrorBoundaryState
> {
  state: PageLoadErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): PageLoadErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error("No se pudo cargar la página.", error);
  }

  render() {
    if (this.state.error) {
      return (
        <main className="route-loading" role="alert">
          <h1>No se pudo cargar esta página</h1>
          <p>Puede que el sitio se haya actualizado. Recargá para obtener la versión más reciente.</p>
          <button className="button-primary" type="button" onClick={() => window.location.reload()}>
            Recargar página
          </button>
        </main>
      );
    }

    return this.props.children;
  }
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
        <PageLoadErrorBoundary>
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
        </PageLoadErrorBoundary>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
