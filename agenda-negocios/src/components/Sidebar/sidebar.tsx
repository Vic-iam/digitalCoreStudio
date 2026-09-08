import {
  Link,
  NavLink,
  useNavigate,
} from "react-router";
import { useEffect, useState } from "react";

import { useAuth } from "../../context/useAuth";
import { getMyBusinesses, getSelectedBusinessId, setSelectedBusinessId } from "../../services/businesses.service";
import type { Business } from "../../types";
import styles from "./Style/Sidebar.module.css";
import { Banknote, BarChart3, CalendarDays, ChartNoAxesCombined, CircleUserRound, ClipboardList, Boxes, LogOut, Users } from "lucide-react";

export default function Sidebar() {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [selectedBusinessId, setSelectedBusinessIdState] = useState("");
  const selectedBusiness = businesses.find((business) => business.id === selectedBusinessId);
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
      if (activeBusinessId) setSelectedBusinessId(activeBusinessId);
    });
  }, []);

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
    <aside className={`${styles.sidebar} sidebar`}>
      {publicBusinessIdentifier ? (
        <Link
          className="brand-link"
          to={`/publicidad/${publicBusinessIdentifier}`}
          aria-label="Ir a la publicidad del negocio"
          title="Ver publicidad del negocio"
        >
          <span className="brand-mark"><CalendarDays size={20} /></span>
          <span className="brand-copy"><strong>Agenda</strong><span>negocios</span></span>
        </Link>
      ) : (
        <div className="brand-link">
          <span className="brand-mark"><CalendarDays size={20} /></span>
          <span className="brand-copy"><strong>Agenda</strong><span>negocios</span></span>
        </div>
      )}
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

      <nav className="sidebar-nav">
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



      </nav>

      <button className="logout-button" type="button" onClick={handleLogout}>
        <LogOut size={18} /> Cerrar sesión
      </button>
    </aside>
  );
}