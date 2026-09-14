import { useState, type FormEvent, type ChangeEvent } from "react";
import { Navigate, useNavigate } from "react-router";
import { Building2, Check, Copy, Image, ShieldCheck, Trash2, Upload, UserRound, Zap } from "lucide-react";
import { useAuth } from "../../context/useAuth";
import { createBusinessAccount } from "../../services/admin.service";
import type { WorkingHours } from "../../services/admin.service";
import { currencyOptions, type CurrencyCode } from "../../lib/currency";
import { minutesToTime } from "../../lib/working-hours";
import Loading from "../../components/Loading/Loading";
import styles from "./Style/AdminCreateUser.module.css";

const WEEKDAYS = ["lunes", "martes", "miércoles", "jueves", "viernes"];
const WEEKEND = ["sábado", "domingo"];
const ALL_DAYS = [...WEEKDAYS, ...WEEKEND];
const TIME_OPTIONS = Array.from({ length: 48 }, (_, index) => minutesToTime(index * 30));

function buildSchedule(activeDays: string[], open: string, close: string): WorkingHours {
  return Object.fromEntries(
    ALL_DAYS.map((day) => [day, { enabled: activeDays.includes(day), open, close }]),
  );
}

export default function AdminCreateUser() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const isAdmin = user?.id === import.meta.env.VITE_ADMIN_USER_ID;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [businessType, setBusinessType] = useState("Veterinaria");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [primaryColor, setPrimaryColor] = useState("#102a43");
  const [secondaryColor, setSecondaryColor] = useState("#285273");
  const [backgroundColor, setBackgroundColor] = useState("#ffffff");
  const [textColor, setTextColor] = useState("#17221d");
  const [titleColor, setTitleColor] = useState("#102a43");
  const [currencyCode, setCurrencyCode] = useState<CurrencyCode>("ARS");
  const [workingHours, setWorkingHours] = useState<WorkingHours>(() =>
    buildSchedule(WEEKDAYS, "09:00", "18:00"),
  );
  const [message, setMessage] = useState("");
  const [createdPublicUrl, setCreatedPublicUrl] = useState("");
  const [loading, setLoading] = useState(false);

  if (!isAdmin) return <Navigate to="/dashboard" replace />;

  const invalidDays = Object.entries(workingHours)
    .filter(([, hours]) => hours.enabled && hours.open >= hours.close)
    .map(([day]) => day);

  function applyPreset(activeDays: string[], open = "09:00", close = "18:00") {
    setWorkingHours(buildSchedule(activeDays, open, close));
  }

  function copyDayToAll(day: string) {
    setWorkingHours((current) => {
      const source = current[day];
      return Object.fromEntries(
        Object.entries(current).map(([key, hours]) =>
          hours.enabled ? [key, { ...hours, open: source.open, close: source.close }] : [key, hours],
        ),
      );
    });
  }

  function handleImageFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setMessage("Elegí un archivo de imagen válido (JPG, PNG, WebP, SVG).");
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result;
      if (typeof result === "string") {
        setLogoUrl(result);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setCreatedPublicUrl("");

    if (!fullName.trim() || !email.trim() || !password || !businessName.trim()) {
      setMessage("Completá nombre, email, contraseña y los datos del negocio para continuar.");
      return;
    }

    if (password.length < 8) {
      setMessage("La contraseña debe tener al menos 8 caracteres.");
      return;
    }

    if (invalidDays.length > 0) {
      setMessage("Revisá los horarios: la hora de cierre debe ser posterior a la de apertura.");
      return;
    }

    setLoading(true);
    try {
      const created = await createBusinessAccount({
        email,
        password,
        fullName,
        businessName,
        businessType,
        phone,
        address,
        logoUrl,
        currencyCode,
        primaryColor,
        secondaryColor,
        backgroundColor,
        textColor,
        titleColor,
        workingHours,
      });
      localStorage.setItem("agenda-active-business-palette", JSON.stringify(created.business));
      const publicSlug = created.business.public_slug ?? created.business.id;
      setCreatedPublicUrl(`${window.location.origin}/publicidad/${publicSlug}`);
      setMessage(`Usuario creado correctamente para ${created.business.name}.`);
      await logout();
      navigate("/login", { replace: true });
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "No se pudo crear el usuario",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <aside className={styles.intro}>
          <div className={styles.introIcon} aria-hidden="true">
            <ShieldCheck size={24} strokeWidth={1.8} />
          </div>
          <p className="eyebrow">Gestión interna</p>
          <h1>Una nueva cuenta, lista para trabajar.</h1>
          <p className={styles.introText}>
            Configurá el acceso y los datos principales del negocio en un solo paso.
          </p>
          <ul className={styles.benefits}>
            <li><Check size={16} /> Acceso seguro para el equipo</li>
            <li><Check size={16} /> Datos del negocio centralizados</li>
            <li><Check size={16} /> Moneda definida desde el inicio</li>
          </ul>
        </aside>
        <div className={styles.formArea}>
          <div className={styles.formHeading}>
            <span className={styles.step}>01 / Alta inicial</span>
            <h2>Crear usuario y negocio</h2>
            <p>Completá la información para habilitar la cuenta.</p>
          </div>
        <form
          className={styles.form}
          onSubmit={(event) => void handleSubmit(event)}
        >
          <div className={styles.sectionTitle}>
            <UserRound size={18} />
            <div><strong>Datos de acceso</strong><span>Quién va a utilizar la cuenta</span></div>
          </div>
          <div className={styles.fieldsGrid}>
            <label className="field">
              Nombre completo
              <input type="text" value={fullName} onChange={(event) => setFullName(event.target.value)} placeholder="Escribe tu nombre completo" required />
            </label>
            <label className="field">
              Email
              <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Escribe tu email" required />
            </label>
            <label className="field fieldWide">
              Contraseña
              <input type="password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Mínimo 8 caracteres" required />
            </label>
          </div>
          <div className={styles.sectionTitle}>
            <Building2 size={18} />
            <div><strong>Datos del negocio</strong><span>Información que verá tu equipo</span></div>
          </div>
          <div className={styles.fieldsGrid}>
            <label className="field fieldWide">
              Nombre del negocio
              <input type="text" value={businessName} onChange={(event) => setBusinessName(event.target.value)} placeholder="Escribe el nombre del negocio" required />
            </label>
            <label className="field">
              Tipo de negocio
              <select value={businessType} onChange={(event) => setBusinessType(event.target.value)}>
                <option>Veterinaria</option><option>Peluquería</option><option>Centro de belleza</option><option>Consultorio</option><option>Barberia</option><option>Taller</option><option>Academia</option><option>Reparación y accesorios para celulares</option>
              </select>
            </label>
            <label className="field">
              Moneda del negocio
              <select value={currencyCode} onChange={(event) => setCurrencyCode(event.target.value as CurrencyCode)}>
                {currencyOptions.map((currency) => <option value={currency.code} key={currency.code}>{currency.label} ({currency.code})</option>)}
              </select>
            </label>
            <label className="field">
              Teléfono
              <input type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="Escribe un número de teléfono" required />
            </label>
            <label className="field">
              Dirección
              <input type="text" value={address} onChange={(event) => setAddress(event.target.value)} placeholder="Escribe la dirección del negocio" required />
            </label>
            
            <div className={styles.imagePickerSection}>
              <div className={styles.imagePickerHeader}>
                <Image size={18} />
                <span>Foto del negocio / Logo principal</span>
              </div>
              <div className={styles.imagePickerBody}>
                <div className={styles.imagePreview}>
                  {logoUrl ? (
                    <img src={logoUrl} alt="Vista previa de la foto del negocio" />
                  ) : (
                    <div className={styles.imagePreviewPlaceholder}>
                      <Image size={24} />
                      <span>Sin foto</span>
                    </div>
                  )}
                </div>
                <div className={styles.imagePickerControls}>
                  <label className={styles.uploadFileBtn}>
                    <Upload size={16} /> Elegir foto desde tu dispositivo
                    <input
                      type="file"
                      accept="image/*"
                      className={styles.hiddenFileInput}
                      onChange={handleImageFileSelect}
                    />
                  </label>
                  {logoUrl && (
                    <button
                      type="button"
                      className={styles.removeImageBtn}
                      onClick={() => setLogoUrl("")}
                    >
                      <Trash2 size={14} /> Quitar foto
                    </button>
                  )}
                  <label className="field" style={{ marginTop: 4 }}>
                    <span className={styles.fieldHint}>O pegá un enlace URL directo a la imagen:</span>
                    <input
                      value={logoUrl}
                      onChange={(event) => setLogoUrl(event.target.value)}
                      placeholder="https://ejemplo.com/foto.jpg o /publicidad/foto.jpg"
                    />
                  </label>
                </div>
              </div>
            </div>
          </div>
          <div className={styles.sectionTitle}>
            <Building2 size={18} />
            <div><strong>Identidad visual</strong><span>Colores del panel de administración y de la página pública</span></div>
          </div>
          <div className={`${styles.fieldsGrid} ${styles.paletteGrid}`}>
            <div className={styles.paletteIntro}>Elegí una paleta coherente. Los cambios se aplican automáticamente a botones, navegación, fondos y textos.</div>
            <label className="field">Color de marca<span className={styles.fieldHint}>Botones y elementos destacados</span><div className={styles.colorField}><input type="color" value={primaryColor} onChange={(event) => setPrimaryColor(event.target.value)} aria-label="Elegir color de marca" /><span>{primaryColor}</span></div></label>
            <label className="field">Color secundario<span className={styles.fieldHint}>Navegación y acciones secundarias</span><div className={styles.colorField}><input type="color" value={secondaryColor} onChange={(event) => setSecondaryColor(event.target.value)} aria-label="Elegir color secundario" /><span>{secondaryColor}</span></div></label>
            <label className="field">Color de fondo<span className={styles.fieldHint}>Superficie principal de la aplicación</span><div className={styles.colorField}><input type="color" value={backgroundColor} onChange={(event) => setBackgroundColor(event.target.value)} aria-label="Elegir color de fondo" /><span>{backgroundColor}</span></div></label>
            <label className="field">Color de texto<span className={styles.fieldHint}>Títulos y contenido principal</span><div className={styles.colorField}><input type="color" value={textColor} onChange={(event) => setTextColor(event.target.value)} aria-label="Elegir color de texto" /><span>{textColor}</span></div></label>
            <label className="field">Color de títulos<span className={styles.fieldHint}>Títulos de páginas y secciones</span><div className={styles.colorField}><input type="color" value={titleColor} onChange={(event) => setTitleColor(event.target.value)} aria-label="Elegir color de títulos" /><span>{titleColor}</span></div></label>
            
            <div className={styles.themePreview} style={{ backgroundColor, color: textColor }}>
              <div className={styles.themePreviewHeader}>
                <span className={styles.themePreviewTitle} style={{ color: titleColor }}>
                  {businessName || "Vista previa de tu negocio"}
                </span>
                <div className={styles.themePreviewActions}>
                  <button type="button" className={styles.themePreviewButtonPrimary} style={{ backgroundColor: primaryColor, color: "#ffffff" }}>
                    Principal
                  </button>
                  <button type="button" className={styles.themePreviewButtonSecondary} style={{ color: secondaryColor, borderColor: secondaryColor }}>
                    Secundario
                  </button>
                </div>
              </div>
              <p className={styles.themePreviewText}>
                Así se adaptarán los colores de tu negocio cuando sea creado.
              </p>
            </div>
          </div>
          <div className={styles.sectionTitle}>
            <Building2 size={18} />
            <div><strong>Horarios de atención</strong><span>Definí cuándo tus clientes pueden solicitar turnos</span></div>
          </div>
          <div className={styles.quickActions}>
            <button type="button" onClick={() => applyPreset(WEEKDAYS)}>
              <Zap size={13} /> Lunes a viernes 9 a 18
            </button>
            <button type="button" onClick={() => applyPreset(ALL_DAYS)}>
              <Zap size={13} /> Todos los días 9 a 18
            </button>
          </div>
          <div className={styles.hoursGrid}>
            <div className={styles.hoursHeader}>
              <span>Día</span>
              <span>Horario de atención</span>
            </div>
            {Object.entries(workingHours).map(([day, hours]) => {
              const isInvalid = hours.enabled && hours.open >= hours.close;
              return (
              <div className={`${styles.hoursRow} ${hours.enabled ? styles.hoursRowActive : ""}`} key={day}>
                <label className={styles.dayToggle}>
                  <input
                    type="checkbox"
                    checked={hours.enabled}
                    onChange={(event) =>
                      setWorkingHours((current) => ({
                        ...current,
                        [day]: { ...current[day], enabled: event.target.checked },
                      }))
                    }
                  />
                  <span>{day.charAt(0).toUpperCase() + day.slice(1)}</span>
                  <small>{hours.enabled ? "Abierto" : "Cerrado"}</small>
                </label>
                <div className={styles.timeRange}>
                  <label>
                    <span>Desde</span>
                    <select
                      className={styles.timeSelect}
                      value={hours.open}
                      disabled={!hours.enabled}
                      aria-label={`Apertura ${day}`}
                      onChange={(event) =>
                        setWorkingHours((current) => ({
                          ...current,
                          [day]: { ...current[day], open: event.target.value },
                        }))
                      }
                    >
                      {TIME_OPTIONS.map((time) => (
                        <option key={time} value={time}>{time}</option>
                      ))}
                    </select>
                  </label>
                  <span className={styles.hoursSeparator}>a</span>
                  <label>
                    <span>Hasta</span>
                    <select
                      className={styles.timeSelect}
                      value={hours.close}
                      disabled={!hours.enabled}
                      aria-label={`Cierre ${day}`}
                      onChange={(event) =>
                        setWorkingHours((current) => ({
                          ...current,
                          [day]: { ...current[day], close: event.target.value },
                        }))
                      }
                    >
                      {TIME_OPTIONS.map((time) => (
                        <option key={time} value={time}>{time}</option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    className={styles.copyButton}
                    disabled={!hours.enabled}
                    title="Aplicar este horario a los demás días abiertos"
                    aria-label={`Copiar horario de ${day} a los demás días abiertos`}
                    onClick={() => copyDayToAll(day)}
                  >
                    <Copy size={14} />
                  </button>
                </div>
                {isInvalid && <small className={styles.hoursError}>El cierre debe ser posterior a la apertura.</small>}
              </div>
              );
            })}
          </div>
          {message && <p className={styles.formMessage}>{message}</p>}
          {createdPublicUrl && (
            <div className={styles.publicUrlMessage}>
              <strong>Página pública creada</strong>
              <a href={createdPublicUrl} target="_blank" rel="noreferrer">
                {createdPublicUrl}
              </a>
              <span>Compartí este enlace con los clientes del negocio.</span>
            </div>
          )}
          <button className="button-primary" type="submit" disabled={loading || invalidDays.length > 0}>
            {loading ? <Loading label="Creando cuenta..." inline size="sm" /> : "Crear cuenta completa"}
          </button>
        </form>
        </div>
      </section>
    </main>
  );
}
