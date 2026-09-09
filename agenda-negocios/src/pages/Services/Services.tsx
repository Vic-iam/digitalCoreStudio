import { useEffect, useState, type FormEvent } from "react";
import Swal from "sweetalert2";
import withReactContent from "sweetalert2-react-content";
import { getMyBusiness } from "../../services/businesses.service";
import {
  createService,
  deleteService,
  getServices,
  updateService,
} from "../../services/services.service";
import type { Service } from "../../types";
import { formatCurrency, type CurrencyCode } from "../../lib/currency";
import Loading from "../../components/Loading/Loading";
import styles from "./Style/Services.module.css";

const ReactSwal = withReactContent(Swal);

export default function Services() {
  const [services, setServices] = useState<Service[]>([]);
  const [currency, setCurrency] = useState<CurrencyCode>("ARS");
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [duration, setDuration] = useState("30");
  const [noEstimatedDuration, setNoEstimatedDuration] = useState(false);
  const [price, setPrice] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  useEffect(() => {
    void (async () => {
      setIsLoading(true);
      try {
        const business = await getMyBusiness();
        if (!business) {
          setError("No se encontró un negocio activo para este usuario.");
          return;
        }
        setCurrency(business.currency_code ?? "ARS");
        const serviceList = await getServices(business.id);
        setServices(serviceList.filter((service) => service.kind === "service"));
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "No se pudieron cargar los servicios",
        );
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const serviceName = name.trim();
    const durationMinutes = noEstimatedDuration ? 0 : Number(duration);
    const priceValue = Number(price);

    setError("");
    setSuccess("");

    if (!serviceName) {
      setError("Ingresá un nombre para el servicio.");
      return;
    }

    if (!noEstimatedDuration && (!Number.isInteger(durationMinutes) || durationMinutes < 5)) {
      setError("La duración debe ser un número entero de al menos 5 minutos.");
      return;
    }

    if (!Number.isFinite(priceValue) || priceValue < 0) {
      setError("Ingresá un precio válido igual o mayor que cero.");
      return;
    }

    if (
      services.some(
        (service) =>
          service.id !== editingService?.id &&
          service.name.trim().toLocaleLowerCase() === serviceName.toLocaleLowerCase(),
      )
    ) {
      setError("Ya existe un servicio con ese nombre.");
      return;
    }

    try {
      setIsSaving(true);
      const business = await getMyBusiness();
      if (!business) {
        setError("No se encontró un negocio activo para este usuario.");
        return;
      }
      const input = {
        name: serviceName,
        description: description.trim() || null,
        kind: "service" as const,
        duration_minutes: durationMinutes,
        price: Number(priceValue.toFixed(2)),
        active: editingService?.active ?? true,
      };
      const service = editingService
        ? await updateService({ id: editingService.id, ...input })
        : await createService({ business_id: business.id, ...input });
      setServices((current) =>
        (editingService
          ? current.map((item) => (item.id === service.id ? service : item))
          : [...current, service]
        ).sort((a, b) => a.name.localeCompare(b.name)),
      );
      setName("");
      setDescription("");
      setDuration("30");
      setNoEstimatedDuration(false);
      setPrice("");
      setShowForm(false);
      setSuccess(
        editingService
          ? `Servicio actualizado: ${service.name}`
          : `Servicio creado: ${service.name}`,
      );
      setEditingService(null);
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "No se pudo crear el servicio",
      );
    } finally {
      setIsSaving(false);
    }
  }

  function startEditing(service: Service) {
    setEditingService(service);
    setName(service.name);
    setDescription(service.description ?? "");
    setNoEstimatedDuration(service.duration_minutes === 0);
    setDuration(String(service.duration_minutes || 30));
    setPrice(String(service.price));
    setError("");
    setSuccess("");
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditingService(null);
    setName("");
    setDescription("");
    setDuration("30");
    setNoEstimatedDuration(false);
    setPrice("");
  }

  async function handleDelete(service: Service) {
    const confirmation = await ReactSwal.fire({
      title: "¿Eliminar servicio?",
      text: `Se eliminará ${service.name}. Esta acción no se puede deshacer.`,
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
      await deleteService(service.id);
      setServices((current) =>
        current.filter((item) => item.id !== service.id),
      );
      setSuccess(`Servicio eliminado: ${service.name}`);
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "No se pudo eliminar el servicio",
      );
    }
  }

  if (isLoading) {
    return (
      <main className={styles.page}>
        <div className={styles.pageLoader}>
          <Loading label="Cargando servicios..." size="lg" />
        </div>
      </main>
    );
  }

  return (
    <section className={styles.page}>
      <header className={`page-header ${styles.header}`}>
        <div>
          <p className="eyebrow">Catálogo</p>
          <h1>Servicios</h1>
          <p>Definí qué ofrecés y cuánto vale tu tiempo.</p>
        </div>
        <button
          className="button-primary"
          type="button"
          onClick={() => {
            if (showForm) {
              closeForm();
            } else {
              setShowForm(true);
            }
          }}
        >
          {showForm ? "Cerrar" : "+ Nuevo servicio"}
        </button>
      </header>
      {error && <p className="error-message">{error}</p>}
      {success && <p className="success-message">{success}</p>}
      {showForm && (
        <form className={`panel form-grid client-form ${styles.formPanel}`} onSubmit={handleSubmit}>
          <div className={styles.formIntro}>
            <div>
              <p className="eyebrow">
                {editingService ? "Editar servicio" : "Nuevo servicio"}
              </p>
              <h2>
                {editingService
                  ? "Actualizá los datos del catálogo"
                  : "Sumá una prestación a tu catálogo"}
              </h2>
              <p className={styles.formNote}>
                Solo se usa en servicios por turnos. Nada de productos para entregar; para eso usá Inventario.
              </p>
            </div>
            <span className={styles.currencyBadge}>{currency}</span>
          </div>
          <label className="field">
            Nombre del servicio
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={80}
              required
            />
          </label>
          <label className="field">
            Descripción
            <input
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={180}
            />
          </label>
          <label className="field">
            Duración (minutos)
            <input
              type="number"
              min="5"
              step="5"
              value={duration}
              onChange={(event) => setDuration(event.target.value)}
              disabled={noEstimatedDuration}
              required={!noEstimatedDuration}
            />
          </label>
          <label className="field">
            <span>Tiempo estimado</span>
            <span className={styles.checkboxField}>
              <input
                type="checkbox"
                checked={noEstimatedDuration}
                onChange={(event) => setNoEstimatedDuration(event.target.checked)}
              />
              Sin tiempo estimado
            </span>
          </label>
          <label className="field">
            Precio ({currency})
            <input
              type="number"
              min="0"
              step="0.01"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              placeholder={`Ej: 2500 ${currency}`}
              required
            />
          </label>
          <div className={`form-actions ${styles.formActions}`}>
            <button className="button-primary" type="submit" disabled={isSaving}>
              {isSaving ? (
                <Loading label="Guardando..." inline size="sm" />
              ) : editingService ? (
                "Guardar cambios"
              ) : (
                "Guardar servicio"
              )}
            </button>
          </div>
        </form>
      )}
      <div className="panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Catálogo activo</p>
            <h2>{services.length} servicios configurados</h2>
          </div>
          <span className={styles.countBadge}>{services.length}</span>
        </div>
        {services.length === 0 ? (
          <p className="empty-state">Agregá tu primer servicio para empezar.</p>
        ) : (
          <div className="table-wrap">
            <table className={styles.servicesTable}>
              <thead>
                <tr>
                  <th>Servicio</th>
                  <th>Duración</th>
                  <th>Precio</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {services.map((service) => (
                  <tr key={service.id}>
                    <td>
                      <strong className={styles.serviceName}>{service.name}</strong>
                      <small className={styles.serviceDescription}>
                        {service.description ?? "Sin descripción"}
                      </small>
                    </td>
                    <td>
                      {service.duration_minutes > 0 ? `${service.duration_minutes} min` : "Sin tiempo estimado"}
                    </td>
                    <td className={styles.priceCell}>
                      {formatCurrency(service.price, currency)}
                    </td>
                    <td>
                      <span className={`${styles.kindBadge} ${styles.serviceBadge}`}>
                        Servicio por turnos
                      </span>
                    </td>
                    <td className={styles.actionsCell}>
                      <button
                        className="icon-button"
                        type="button"
                        onClick={() => startEditing(service)}
                        aria-label={`Editar ${service.name}`}
                        title="Editar servicio"
                      >
                        Editar
                      </button>{" "}
                      <button
                        className="icon-button"
                        type="button"
                        onClick={() => void handleDelete(service)}
                        aria-label={`Eliminar ${service.name}`}
                        title="Eliminar servicio"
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
