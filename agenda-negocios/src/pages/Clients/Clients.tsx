import { useEffect, useState, type FormEvent } from "react";
import { CalendarDays, Mail, Phone, Plus, Search, Star, Trash2, UsersRound, UserRoundPlus } from "lucide-react";
import Swal from "sweetalert2";
import withReactContent from "sweetalert2-react-content";
import { getMyBusiness } from "../../services/businesses.service";
import {
  createClient,
  deleteClient,
  getClients,
  updateClientFrequency,
} from "../../services/clients.service";
import type { Client } from "../../types";
import Loading from "../../components/Loading/Loading";
import styles from "./Style/Clients.module.css";

const ReactSwal = withReactContent(Swal);

export default function Clients() {
  const [clients, setClients] = useState<Client[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const frequentClients = clients.filter((client) => client.is_frequent).length;
  const clientsWithContact = clients.filter((client) => client.phone || client.email).length;
  const filteredClients = clients.filter((client) => {
    const query = search.trim().toLocaleLowerCase();
    return !query || [client.name, client.phone, client.email, client.notes]
      .some((value) => value?.toLocaleLowerCase().includes(query));
  });

  useEffect(() => {
    void (async () => {
      try {
        const business = await getMyBusiness();
        if (!business) {
          setError("No se encontró un negocio activo para este usuario.");
          return;
        }
        setClients(await getClients(business.id));
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "No se pudieron cargar los clientes",
        );
      }
    })();
  }, []);
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clientName = name.trim();
    const clientPhone = phone.trim();
    const clientEmail = email.trim().toLowerCase();
    const normalizedPhone = clientPhone.replace(/\D/g, "");

    setError("");
    setSuccess("");

    if (clientName.length < 2) {
      setError("Ingresá un nombre válido de al menos 2 caracteres.");
      return;
    }

    if (!clientPhone && !clientEmail) {
      setError("Agregá al menos un teléfono o un email para guardar el cliente.");
      return;
    }

    if (clientEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clientEmail)) {
      setError("Ingresá un email válido.");
      return;
    }

    if (clientPhone && !/^[\d\s()+-]{7,20}$/.test(clientPhone)) {
      setError("Ingresá un teléfono válido.");
      return;
    }

    if (
      clients.some(
        (client) =>
          (clientEmail && client.email?.trim().toLowerCase() === clientEmail) ||
          (normalizedPhone && client.phone?.replace(/\D/g, "") === normalizedPhone),
      )
    ) {
      setError("Ya existe un cliente con ese email o teléfono.");
      return;
    }

    setIsSaving(true);
    try {
      const business = await getMyBusiness();
      if (!business) {
        setError("No se encontró un negocio activo para este usuario.");
        return;
      }
      const client = await createClient({
        business_id: business.id,
        name: clientName,
        phone: clientPhone || null,
        email: clientEmail || null,
        notes: notes.trim() || null,
      });
      setClients((current) =>
        [...current, client].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setName("");
      setPhone("");
      setEmail("");
      setNotes("");
      setShowForm(false);
      setSuccess(`Cliente creado: ${client.name}`);
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "No se pudo crear el cliente",
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function handleFrequencyChange(client: Client) {
    const nextValue = !client.is_frequent;
    setError("");
    setClients((current) =>
      current.map((item) =>
        item.id === client.id ? { ...item, is_frequent: nextValue } : item,
      ),
    );

    try {
      await updateClientFrequency(client.id, nextValue);
      setSuccess(
        nextValue
          ? `${client.name} marcado como cliente frecuente.`
          : `${client.name} quitado de clientes frecuentes.`,
      );
    } catch (updateError) {
      setClients((current) =>
        current.map((item) =>
          item.id === client.id ? { ...item, is_frequent: client.is_frequent } : item,
        ),
      );
      setError(
        updateError instanceof Error
          ? updateError.message
          : "No se pudo actualizar el cliente",
      );
    }
  }

  async function handleDelete(client: Client) {
    const confirmation = await ReactSwal.fire({
      title: "¿Eliminar cliente?",
      text: `Se eliminará a ${client.name}. Esta acción no se puede deshacer.`,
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
      await deleteClient(client.id);
      setClients((current) =>
        current.filter((currentClient) => currentClient.id !== client.id),
      );
      setSuccess(`Cliente eliminado: ${client.name}`);
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "No se pudo eliminar el cliente",
      );
    }
  }

  return (
    <section className={styles.page}>
      <header className={`page-header ${styles.pageHeader}`}>
        <div>
          <p className="eyebrow">Relaciones</p>
          <h1>Clientes</h1>
          <p>Una vista clara de las personas que confían en tu negocio.</p>
        </div>
        <button
          className={`button-primary ${styles.addButton}`}
          type="button"
          onClick={() => setShowForm((visible) => !visible)}
        >
          {showForm ? "Cerrar" : <><Plus size={18} strokeWidth={2.5} /> Nuevo cliente</>}
        </button>
      </header>
      {error && <p className="error-message">{error}</p>}
      {success && <p className="success-message">{success}</p>}

      <div className={styles.summaryGrid}>
        <article className={styles.summaryCard}>
          <UsersRound size={20} aria-hidden="true" />
          <div><span>Clientes registrados</span><strong>{clients.length}</strong></div>
        </article>
        <article className={styles.summaryCard}>
          <Star size={20} aria-hidden="true" />
          <div><span>Clientes frecuentes</span><strong>{frequentClients}</strong></div>
        </article>
        <article className={styles.summaryCard}>
          <Phone size={20} aria-hidden="true" />
          <div><span>Con datos de contacto</span><strong>{clientsWithContact}</strong></div>
        </article>
      </div>

      {showForm && (
        <form className={`panel form-grid client-form ${styles.formPanel}`} onSubmit={handleSubmit}>
          <div className={styles.formIntro}>
            <div>
              <p className="eyebrow">Nuevo cliente</p>
              <h2>Registrá una persona de tu negocio</h2>
            </div>
            <span className={styles.formHint}>Contacto y seguimiento</span>
          </div>
          <label className="field">
            Nombre
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={100}
              placeholder="Ej: María López"
              required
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
            Email
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              maxLength={120}
              placeholder="maria@ejemplo.com"
            />
          </label>
          <label className="field field-wide">
            Notas
            <textarea
              rows={2}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              maxLength={240}
              placeholder="Preferencias, observaciones o información útil"
            />
          </label>
          <div className={`form-actions ${styles.formActions}`}>
            <button className="button-primary" type="submit" disabled={isSaving}>
              {isSaving ? <Loading label="Guardando..." inline size="sm" /> : "Guardar cliente"}
            </button>
          </div>
        </form>
      )}
      <div className={`panel ${styles.listPanel}`}>
        <div className={`panel-header ${styles.listHeader}`}>
          <div className={styles.listTitle}>
            <p className="eyebrow">Base de clientes</p>
            <h2>Tu cartera de clientes</h2>
            <p>{clients.length} {clients.length === 1 ? "persona registrada" : "personas registradas"}</p>
          </div>
          <label className={styles.searchBox}>
            <Search size={17} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por nombre o contacto"
              aria-label="Buscar clientes"
            />
          </label>
        </div>
        {clients.length === 0 ? (
          <div className={styles.emptyState}>
            <UsersRound size={30} aria-hidden="true" />
            <strong>Todavía no hay clientes</strong>
            <p>Agregá el primer contacto para empezar a organizar tu cartera.</p>
            <button className="button-secondary" type="button" onClick={() => setShowForm(true)}>
              <UserRoundPlus size={17} /> Crear primer cliente
            </button>
          </div>
        ) : filteredClients.length === 0 ? (
          <div className={styles.emptyState}>
            <Search size={26} aria-hidden="true" />
            <strong>No encontramos coincidencias</strong>
            <p>Probá con otro nombre, teléfono o email.</p>
          </div>
        ) : (
          <div className={`table-wrap ${styles.tableWrap}`}>
            <table className={styles.clientsTable}>
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Contacto</th>
                  <th>Estado</th>
                  <th>Fecha de alta</th>
                  <th aria-label="Acciones"></th>
                </tr>
              </thead>
              <tbody>
                {filteredClients.map((client) => (
                  <tr key={client.id}>
                    <td>
                      <strong className={styles.clientName}>{client.name}</strong>
                      {client.is_frequent && (
                        <span className={styles.frequentBadge}>Cliente frecuente</span>
                      )}
                      {client.notes && (
                        <small className={styles.clientNotes}>{client.notes}</small>
                      )}
                    </td>
                    <td>
                      <div className={styles.contactList}>
                        {client.phone && <span><Phone size={14} aria-hidden="true" />{client.phone}</span>}
                        {client.email && <span><Mail size={14} aria-hidden="true" />{client.email}</span>}
                        {!client.phone && !client.email && <span className={styles.noContact}>Sin datos de contacto</span>}
                      </div>
                    </td>
                    <td className={styles.frequencyCell}>
                      <label className={styles.frequencyToggle}>
                        <input
                          type="checkbox"
                          checked={client.is_frequent}
                          onChange={() => void handleFrequencyChange(client)}
                          aria-label={`${client.is_frequent ? "Quitar" : "Marcar"} a ${client.name} como cliente frecuente`}
                        />
                        <span>{client.is_frequent ? "Sí" : "No"}</span>
                      </label>
                    </td>
                    <td>
                      <span className={styles.dateCell}>
                        <CalendarDays size={14} aria-hidden="true" />
                        {new Date(client.created_at).toLocaleDateString("es-AR")}
                      </span>
                    </td>
                    <td className={styles.actionsCell}>
                      <button
                        className={styles.deleteButton}
                        type="button"
                        onClick={() => void handleDelete(client)}
                        aria-label={`Eliminar ${client.name}`}
                        title="Eliminar cliente"
                      >
                        <Trash2 size={17} aria-hidden="true" />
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
