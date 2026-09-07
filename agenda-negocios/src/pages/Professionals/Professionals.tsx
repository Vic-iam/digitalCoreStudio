import { useEffect, useState, type FormEvent } from "react";
import Swal from "sweetalert2";
import withReactContent from "sweetalert2-react-content";
import { getMyBusiness } from "../../services/businesses.service";
import {
  createProfessional,
  deleteProfessional,
  getProfessionals,
  updateProfessional,
  type ProfessionalPosition,
} from "../../services/professionals.service";
import type { Professional } from "../../types";
import Loading from "../../components/Loading/Loading";
import styles from "./Style/Professionals.module.css";

const ReactSwal = withReactContent(Swal);

const POSITIONS: Array<{ value: ProfessionalPosition; label: string }> = [
  { value: "owner", label: "Dueño" },
  { value: "manager", label: "Manager" },
  { value: "professional", label: "Profesional" },
  { value: "assistant", label: "Asistente" },
  { value: "receptionist", label: "Recepcionista" },
];

export default function Professionals() {
  const [professionals, setProfessionals] = useState<Professional[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [position, setPosition] = useState<ProfessionalPosition>("professional");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const business = await getMyBusiness();
        if (business) {
          const list = await getProfessionals(business.id);
          setProfessionals(list);
        }
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "No se pudo cargar el equipo",
        );
      }
    })();
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    const professionalName = name.trim();
    const professionalEmail = email.trim().toLowerCase();
    const professionalPhone = phone.trim();

    if (professionalName.length < 2) {
      setError("Ingresá un nombre válido de al menos 2 caracteres.");
      return;
    }

    if (professionalEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(professionalEmail)) {
      setError("Ingresá un email válido.");
      return;
    }

    if (professionalPhone && !/^[\d\s()+-]{7,20}$/.test(professionalPhone)) {
      setError("Ingresá un teléfono válido.");
      return;
    }

    if (
      professionals.some(
        (professional) =>
          professional.name.trim().toLocaleLowerCase() ===
          professionalName.toLocaleLowerCase(),
      )
    ) {
      setError("Ya existe un profesional con ese nombre.");
      return;
    }

    setIsSubmitting(true);

    try {
      const business = await getMyBusiness();
      if (!business) {
        setError("No se encontró tu negocio activo");
        return;
      }

      const professional = await createProfessional({
        business_id: business.id,
        name: professionalName,
        email: professionalEmail || null,
        phone: professionalPhone || null,
        position,
        active: true,
      });

      setProfessionals((current) =>
        [...current, professional].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setName("");
      setEmail("");
      setPhone("");
      setPosition("professional");
      setShowForm(false);
      setSuccess(`Profesional agregado: ${professional.name}`);
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "No se pudo crear el profesional",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDelete(professional: Professional) {
    const confirmation = await ReactSwal.fire({
      title: "¿Eliminar profesional?",
      text: `Se eliminará a ${professional.name}. Esta acción no se puede deshacer.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Sí, eliminar",
      cancelButtonText: "Cancelar",
      reverseButtons: true,
      focusCancel: true,
    });
    if (!confirmation.isConfirmed) return;

    try {
      setError("");
      setSuccess("");
      await deleteProfessional(professional.id);
      setProfessionals((current) =>
        current.filter((item) => item.id !== professional.id),
      );
      setSuccess(`Profesional eliminado: ${professional.name}`);
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "No se pudo eliminar el profesional",
      );
    }
  }

  async function handlePositionChange(id: string, nextPosition: ProfessionalPosition) {
    try {
      const updated = await updateProfessional(id, { position: nextPosition });
      setProfessionals((current) =>
        current.map((professional) =>
          professional.id === id ? updated : professional,
        ),
      );
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : "No se pudo actualizar la posición",
      );
    }
  }

  return (
    <section className={styles.page}>
      <header className="page-header">
        <div>
          <p className="eyebrow">Equipo</p>
          <h1>Profesionales</h1>
          <p>Administrá tu personal y configurá la posición de cada empleado.</p>
        </div>
        <button
          className="button-primary"
          type="button"
          onClick={() => setShowForm((visible) => !visible)}
        >
          {showForm ? "Cerrar" : "+ Nuevo profesional"}
        </button>
      </header>

      {error && <p className="error-message">{error}</p>}
      {success && <p className="success-message">{success}</p>}

      {showForm && (
        <form className={`panel form-grid client-form ${styles.formPanel}`} onSubmit={handleSubmit}>
          <div className={styles.formIntro}>
            <div>
              <p className="eyebrow">Nuevo integrante</p>
              <h2>Sumá una persona al equipo</h2>
            </div>
            <span className={styles.formHint}>Datos de contacto</span>
          </div>
          <label className="field">
            Nombre completo
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={80}
              placeholder="Ej: Ana García"
              required
            />
          </label>

          <label className="field">
            Email
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              maxLength={120}
              placeholder="ana@ejemplo.com"
            />
          </label>

          <label className="field">
            Teléfono
            <input
              type="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              maxLength={20}
              placeholder="Ej: 11 5555 4444"
            />
          </label>

          <label className="field">
            Posición
            <select
              value={position}
              onChange={(event) => setPosition(event.target.value as ProfessionalPosition)}
            >
              {POSITIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <div className={`form-actions ${styles.formActions}`}>
            <button className="button-primary" type="submit" disabled={isSubmitting}>
              {isSubmitting ? <Loading label="Guardando..." inline size="sm" /> : "Guardar profesional"}
            </button>
          </div>
        </form>
      )}

      <div className="panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Equipo activo</p>
            <h2>{professionals.length} profesionales registrados</h2>
          </div>
          <span className={styles.countBadge}>{professionals.length}</span>
        </div>

        {professionals.length === 0 ? (
          <p className="empty-state">Todavía no agregaste empleados a tu equipo.</p>
        ) : (
          <div className="table-wrap">
            <table className={styles.professionalsTable}>
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Posición</th>
                  <th>Email</th>
                  <th>Teléfono</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {professionals.map((professional) => (
                  <tr key={professional.id}>
                    <td>
                      <strong className={styles.professionalName}>{professional.name}</strong>
                      <small className={styles.professionalMeta}>
                        {professional.active ? "Disponible" : "Inactivo"}
                      </small>
                    </td>
                    <td>
                      <select
                        className={styles.positionSelect}
                        value={professional.position}
                        onChange={(event) =>
                          handlePositionChange(
                            professional.id,
                            event.target.value as ProfessionalPosition,
                          )
                        }
                        aria-label={`Cambiar posición de ${professional.name}`}
                        style={{ minWidth: "140px" }}
                      >
                        {POSITIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>{professional.email ?? "-"}</td>
                    <td>{professional.phone ?? "-"}</td>
                    <td className={styles.actionsCell}>
                      <button
                        className="icon-button"
                        type="button"
                        onClick={() => void handleDelete(professional)}
                        aria-label={`Eliminar ${professional.name}`}
                        title="Eliminar profesional"
                      >
                        Eliminar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
