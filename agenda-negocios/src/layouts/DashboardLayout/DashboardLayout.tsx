import { useEffect, useState, type CSSProperties } from "react";
import Sidebar from "../../components/Sidebar/sidebar";
import NotificationBell from "../../components/NotificationBell/NotificationBell";
import { getMyBusiness } from "../../services/businesses.service";
import type { Business } from "../../types";
import { Outlet } from "react-router";
import styles from "./Style/DashboardLayout.module.css";

export default function DashboardLayout() {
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

  return (
    <div
      className={`${styles.shell} app-shell business-theme`}
      style={{
        "--business-primary": business?.primary_color ?? "#102a43",
        "--business-secondary": business?.secondary_color ?? "#285273",
        "--business-background": business?.background_color ?? "#ffffff",
        "--business-text": business?.text_color ?? "#17221d",
        "--business-title": business?.title_color ?? "#102a43",
      } as CSSProperties}
    >
      <Sidebar />

      <main className="page-content">
        <div className={styles.globalActions}>
          <NotificationBell />
        </div>
        <Outlet />
      </main>
    </div>
  );
}
