import { useEffect, useRef, useState, type CSSProperties } from "react";
import Sidebar from "../../components/Sidebar/sidebar";
import Loading from "../../components/Loading/Loading";
import NotificationBell from "../../components/NotificationBell/NotificationBell";
import { getMyBusiness } from "../../services/businesses.service";
import type { Business } from "../../types";
import { Outlet, useLocation } from "react-router";
import styles from "./Style/DashboardLayout.module.css";

export default function DashboardLayout() {
  const location = useLocation();
  const previousPath = useRef(location.pathname);
  const [isNavigating, setIsNavigating] = useState(false);
  const [business, setBusiness] = useState<Business | null>(() => {
    try {
      return JSON.parse(localStorage.getItem("agenda-active-business-palette") ?? "null") as Business | null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    void getMyBusiness().then((currentBusiness) => {
      setBusiness(currentBusiness);
      if (currentBusiness) {
        localStorage.setItem("agenda-active-business-palette", JSON.stringify(currentBusiness));
      }
    }).catch(() => setBusiness(null));
  }, []);

  useEffect(() => {
    if (previousPath.current === location.pathname) {
      return;
    }

    previousPath.current = location.pathname;
    setIsNavigating(true);
    const timeoutId = window.setTimeout(() => setIsNavigating(false), 1000);

    return () => window.clearTimeout(timeoutId);
  }, [location.pathname]);

  return (
    <div
      className={`${styles.shell} app-shell business-theme`}
      style={{
        "--business-primary": business?.primary_color ?? "#39714d",
        "--business-secondary": business?.secondary_color ?? "#285273",
        "--business-background": business?.background_color ?? "#eef3f8",
        "--business-text": business?.text_color ?? "#17221d",
        "--business-title": business?.title_color ?? "#102a43",
      } as CSSProperties}
    >
      <Sidebar />

      <main className="page-content">
        <div className={styles.globalActions}>
          <NotificationBell />
        </div>
        {isNavigating && (
          <div className={styles.navigationLoader}>
            <Loading label="Cargando..." />
          </div>
        )}
        <Outlet />
      </main>
    </div>
  );
}
