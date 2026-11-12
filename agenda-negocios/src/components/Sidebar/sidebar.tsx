import {
  Link,
  NavLink,
  useNavigate,
} from "react-router";
import { useEffect, useState } from "react";
import type { CSSProperties } from "react";

import { useAuth } from "../../context/useAuth";
import { getMyBusinesses, getSelectedBusinessId, setSelectedBusinessId } from "../../services/businesses.service";
import type { Business } from "../../types";
import styles from "./Style/Sidebar.module.css";
import { applyBusinessBranding } from "../../lib/branding";
import { Banknote, BarChart3, Building2, CalendarDays, ChartNoAxesCombined, CircleUserRound, ClipboardList, Boxes, LogOut, Menu, Stethoscope, Users, X } from "lucide-react";

function getCachedBusiness(): Business | null {
  try {
    return JSON.parse(localStorage.getItem("agenda-active-business-palette") ?? "null") as Business | null;
  } catch {
    return null;
  }
}

export default function Sidebar() {
  const navigate = useNavigate();
  const { logout, user } = useAuth();
  const isAdmin = user?.id === import.meta.env.VITE_ADMIN_USER_ID;
  const [businesses, setBusinesses] = useState<Business[]>(() => {
    const cachedBusiness = getCachedBusiness();
    return cachedBusiness ? [cachedBusiness] : [];
  });
  const [selectedBusinessId, setSelectedBusinessIdState] = useState(() => getCachedBusiness()?.id ?? "");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const selectedBusiness = businesses.find((business) => business.id === selectedBusinessId);
  const supportsClinicalHistory = ["veterinaria", "consultorio"].includes(selectedBusiness?.business_type.trim().toLocaleLowerCase() ?? "");
  const publicBusinessIdentifier = selectedBusiness?.public_slug ?? selectedBusinessId;

  useEffect(() => {
    void getMyBusinesses().then((availableBusinesses) => {
      setBusinesses(availableBusinesses);
      const currentId = getSelectedBusinessId();
      const selected = availableBusinesses.some((business) => business.id === currentId)
        ? currentId
        : availableBusinesses[0]?.id ?? "";
      const activeBusinessId = selected ?? "";
      setSelectedBusinessIdState(activeBusinessId);
      const activeBusiness = availableBusinesses.find((business) => business.id === activeBusinessId);
      if (activeBusinessId) setSelectedBusinessId(activeBusinessId);
      if (activeBusiness) localStorage.setItem("agenda-active-business-palette", JSON.stringify(activeBusiness));
    });
  }, []);

  useEffect(() => {
    applyBusinessBranding(selectedBusiness ?? null);
  }, [selectedBusiness]);

  function handleBusinessChange(businessId: string) {
    setSelectedBusinessId(businessId);
    setSelectedBusinessIdState(businessId);
    window.location.reload();
  }

  async function handleLogout() {
    try {
      await logout();

      navigate("/login", {
        replace: true,
      });
    } catch (error) {
      console.error(
        "No se pudo cerrar la sesión:",
        error
      );
    }
  }

  return (
    <aside
      className={`${styles.sidebar} sidebar`}
      style={{
        "--sidebar-brand": selectedBusiness?.primary_color ?? "#edc85b",
        "--sidebar-secondary": selectedBusiness?.secondary_color ?? "#285273",
        "--sidebar-background": selectedBusiness?.background_color ?? "#17324d",
        "--sidebar-text": selectedBusiness?.text_color ?? "#dce9df",
        "--sidebar-title": selectedBusiness?.title_color ?? "#ffffff",
      } as CSSProperties}
    >
      {publicBusinessIdentifier ? (
        <Link
          className="brand-link"
          to={`/publicidad/${publicBusinessIdentifier}`}
          aria-label="Ir a la publicidad del negocio"
          title="Ver publicidad del negocio"
        >
          <span className="brand-copy"><strong>{selectedBusiness?.name ?? "Negocio"}</strong><span>Administración</span></span>
        </Link>
      ) : (
        <div className="brand-link">
          <span className="brand-copy"><strong>Negocio</strong><span>Administración</span></span>
        </div>
      )}
      <button
        className={styles.mobileMenuButton}
        type="button"
        aria-label={mobileMenuOpen ? "Cerrar menú" : "Abrir menú"}
        aria-expanded={mobileMenuOpen}
        aria-controls="dashboard-navigation"
        onClick={() => setMobileMenuOpen((current) => !current)}
      >
        {mobileMenuOpen ? <X size={21} /> : <Menu size={21} />}
      </button>
      {businesses.length > 1 && (
        <label className={styles.businessSelector}>
          <span>Sitio activo</span>
          <select value={selectedBusinessId} onChange={(event) => handleBusinessChange(event.target.value)}>
            {businesses.map((business) => (
              <option value={business.id} key={business.id}>{business.name}</option>
            ))}
          </select>
        </label>
      )}

      <nav
        id="dashboard-navigation"
        className={`sidebar-nav ${mobileMenuOpen ? "sidebar-nav-open" : ""}`}
        onClick={() => setMobileMenuOpen(false)}
      >
        <NavLink to="/dashboard" className={({ isActive }) => isActive ? "active" : ""}>
          <ChartNoAxesCombined size={18} /> Dashboard
        </NavLink>

        <NavLink to="/turnos" className={({ isActive }) => isActive ? "active" : ""}>
          <CalendarDays size={18} /> Agenda
        </NavLink>

        <NavLink to="/caja" className={({ isActive }) => isActive ? "active" : ""}>
          <Banknote size={18} /> Caja diaria
        </NavLink>

        <NavLink to="/reportes" className={({ isActive }) => isActive ? "active" : ""}>
          <BarChart3 size={18} /> Métricas y reportes
        </NavLink>

        <NavLink to="/servicios" className={({ isActive }) => isActive ? "active" : ""}>
          <ClipboardList size={18} /> Servicios
        </NavLink>

        <NavLink to="/profesionales" className={({ isActive }) => isActive ? "active" : ""}>
          <Users size={18} /> Profesionales
        </NavLink>

        <NavLink to="/inventario" className={({ isActive }) => isActive ? "active" : ""}>
          <Boxes size={18} /> Inventario
        </NavLink>

        <NavLink to="/clientes" className={({ isActive }) => isActive ? "active" : ""}>
          <CircleUserRound size={18} /> Clientes
        </NavLink>

        {supportsClinicalHistory && (
          <NavLink to="/historial-clinico" className={({ isActive }) => isActive ? "active" : ""}>
            <Stethoscope size={18} /> Historial clínico
          </NavLink>
        )}

        {isAdmin && (
          <NavLink to="/admin/editar-negocio" className={({ isActive }) => isActive ? "active" : ""}>
            <Building2 size={18} /> Editar negocio
          </NavLink>
        )}



      </nav>

      <button className={`logout-button ${styles.mobileLogout} ${mobileMenuOpen ? styles.mobileLogoutOpen : ""}`} type="button" onClick={handleLogout}>
        <LogOut size={18} /> Cerrar sesión
      </button>
    </aside>
  );
}