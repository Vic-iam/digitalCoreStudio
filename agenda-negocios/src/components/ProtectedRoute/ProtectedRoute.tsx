import { Navigate, Outlet } from "react-router";
import { useAuth } from "../../context/useAuth";
import Loading from "../Loading/Loading";
import styles from "./Style/ProtectedRoute.module.css";

export default function ProtectedRoute() {
  const { user, loading, sessionError, retrySession } = useAuth();

  if (loading) {
    return (
      <main className={styles.page}>
        <Loading label="Cargando sesión..." size="lg" />
      </main>
    );
  }

  if (sessionError) {
    return (
      <main className={styles.page}>
        <section className={styles.card}>
          <h1>No se pudo validar la sesión</h1>
          <p>{sessionError}</p>
          <button className="button-primary" type="button" onClick={() => void retrySession()}>
            Reintentar
          </button>
        </section>
      </main>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}