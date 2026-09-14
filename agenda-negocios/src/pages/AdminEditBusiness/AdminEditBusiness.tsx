import { useEffect, useState, type FormEvent } from "react";
import { Navigate } from "react-router";
import { Building2, Save } from "lucide-react";
import { useAuth } from "../../context/useAuth";
import { getAdminBusinesses, updateAdminBusiness } from "../../services/admin.service";
import { currencyOptions, type CurrencyCode } from "../../lib/currency";
import Loading from "../../components/Loading/Loading";
import styles from "../AdminCreateUser/Style/AdminCreateUser.module.css";

type EditableBusiness = Awaited<ReturnType<typeof getAdminBusinesses>>[number];

export default function AdminEditBusiness() {
  const { user } = useAuth();
  const isAdmin = user?.id === import.meta.env.VITE_ADMIN_USER_ID;
  const [businesses, setBusinesses] = useState<EditableBusiness[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [form, setForm] = useState({ name: "", email: "", businessType: "", phone: "", address: "", currencyCode: "ARS" as CurrencyCode, primaryColor: "#102a43", secondaryColor: "#285273", backgroundColor: "#ffffff", textColor: "#17221d", titleColor: "#102a43" });
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    void getAdminBusinesses().then((items) => {
      setBusinesses(items);
    }).catch((error) => setMessage(error instanceof Error ? error.message : "No se pudieron cargar los negocios")).finally(() => setLoading(false));
  }, [isAdmin]);

  function selectBusiness(business: EditableBusiness) {
    setSelectedId(business.id);
    setForm({ name: business.name, email: business.owner_email, businessType: business.business_type, phone: business.phone ?? "", address: business.address ?? "", currencyCode: business.currency_code, primaryColor: business.primary_color, secondaryColor: business.secondary_color ?? "#285273", backgroundColor: business.background_color ?? "#ffffff", textColor: business.text_color ?? "#17221d", titleColor: business.title_color ?? "#102a43" });
    setMessage("");
  }

  function updateField<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      const updated = await updateAdminBusiness({ id: selectedId, ...form });
      setBusinesses((current) => current.map((business) => business.id === updated.id ? updated : business));
      localStorage.setItem("agenda-active-business-palette", JSON.stringify(updated));
      setMessage("Negocio actualizado correctamente.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No se pudo actualizar el negocio");
    } finally {
      setSaving(false);
    }
  }

  if (!isAdmin) return <Navigate to="/dashboard" replace />;
  if (loading) return <main className={styles.page}><Loading label="Cargando negocios..." size="lg" /></main>;

  return <main className={styles.page}>
    <section className={styles.card}>
      <aside className={styles.intro}>
        <div className={styles.introIcon}><Building2 size={24} /></div>
        <p className="eyebrow">Administración exclusiva</p>
        <h1>Editar negocio</h1>
        <p className={styles.introText}>Actualizá la información y la identidad visual de cualquier negocio.</p>
      </aside>
      <div className={styles.formArea}>
        <div className={styles.formHeading}><span className={styles.step}>Configuración</span><h2>Datos editables</h2><p>Los cambios se aplican al panel y a la página pública.</p></div>
        {message && <p className="success-message">{message}</p>}
        <label className="field">Elegí el negocio que querés editar<select value={selectedId} onChange={(event) => { const business = businesses.find((item) => item.id === event.target.value); if (business) selectBusiness(business); }}>
          <option value="">Seleccioná un negocio</option>
          {businesses.map((business) => <option value={business.id} key={business.id}>{business.name}</option>)}
        </select></label>
        {!selectedId ? (
          <p className="empty-state">Elegí un negocio para cargar y editar sus datos.</p>
        ) : (
        <form className={styles.form} onSubmit={(event) => void handleSubmit(event)}>
          <label className="field">Nombre<input value={form.name} onChange={(event) => updateField("name", event.target.value)} required /></label>
          <label className="field">Correo de acceso<input type="email" value={form.email} onChange={(event) => updateField("email", event.target.value)} required /></label>
          <label className="field">Tipo de negocio<select value={form.businessType} onChange={(event) => updateField("businessType", event.target.value)} required>
            <option>Veterinaria</option><option>Peluquería</option><option>Centro de belleza</option><option>Consultorio</option><option>Barberia</option><option>Taller</option><option>Academia</option><option>Reparación y accesorios para celulares</option>
          </select></label>
          <label className="field">Teléfono<input value={form.phone} onChange={(event) => updateField("phone", event.target.value)} /></label>
          <label className="field">Dirección<input value={form.address} onChange={(event) => updateField("address", event.target.value)} /></label>
          <label className="field">Moneda<select value={form.currencyCode} onChange={(event) => updateField("currencyCode", event.target.value as CurrencyCode)}>{currencyOptions.map((currency) => <option value={currency.code} key={currency.code}>{currency.label} ({currency.code})</option>)}</select></label>
          
          <div className={styles.sectionTitle}><Building2 size={18} /><div><strong>Identidad visual</strong><span>Colores del panel y de la página pública</span></div></div>
          <div className={`${styles.fieldsGrid} ${styles.paletteGrid}`}>
            <div className={styles.paletteIntro}>Editá cada área de color sin afectar los datos operativos del negocio.</div>
            {(["primaryColor", "secondaryColor", "backgroundColor", "textColor", "titleColor"] as const).map((key) => <label className="field" key={key}>{key === "primaryColor" ? "Color de marca" : key === "secondaryColor" ? "Color secundario" : key === "backgroundColor" ? "Color de fondo" : key === "textColor" ? "Color de texto" : "Color de títulos"}<span className={styles.fieldHint}>{key === "primaryColor" ? "Botones y destacados" : key === "secondaryColor" ? "Navegación y acciones" : key === "backgroundColor" ? "Superficie principal" : key === "textColor" ? "Contenido normal" : "Títulos de páginas y secciones"}</span><span className={styles.colorField}><input type="color" value={form[key]} onChange={(event) => updateField(key, event.target.value)} /><span>{form[key]}</span></span></label>)}
          </div>
          <div className="form-actions"><button className="button-primary" type="submit" disabled={saving}><Save size={17} /> {saving ? "Guardando..." : "Guardar cambios"}</button></div>
        </form>
        )}
      </div>
    </section>
  </main>;
}
