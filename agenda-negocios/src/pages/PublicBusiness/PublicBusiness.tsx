import { useEffect, useMemo, useState, type CSSProperties } from "react";
import {
  ArrowRight,
  CalendarDays,
  Clock3,
  MapPin,
  Menu,
  Phone,
  Sparkles,
  X,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { useParams } from "react-router";
import { requestPublicAppointment } from "../../services/appointments.service";
import {
  getMyBusiness,
  getPublicBusiness,
} from "../../services/businesses.service";
import { getPublicProfessionals } from "../../services/professionals.service";
import { getPublicServices } from "../../services/services.service";
import type { Business, Professional, Service } from "../../types";
import { formatCurrency } from "../../lib/currency";
import styles from "./PublicBusiness.module.css";
import { getBusinessPageContent } from "./publicBusiness.config";

type PublicBusinessData = Pick<
  Business,
  | "id"
  | "name"
  | "business_type"
  | "phone"
  | "address"
  | "primary_color"
  | "currency_code"
>;
type BookingFormValues = {
  name: string;
  phone: string;
  email: string;
  serviceId: string;
  professionalId: string;
  date: string;
  time: string;
  notes: string;
};

const today = new Date().toISOString().slice(0, 10);

export default function PublicBusiness() {
  const { businessId } = useParams();
  const [resolvedBusinessId, setResolvedBusinessId] = useState(
    businessId ?? "",
  );
  const [business, setBusiness] = useState<PublicBusinessData | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [professionals, setProfessionals] = useState<Professional[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    getValues,
    formState: { errors },
  } = useForm<BookingFormValues>({
    mode: "onBlur",
    defaultValues: {
      name: "",
      phone: "",
      email: "",
      serviceId: "",
      professionalId: "",
      date: "",
      time: "",
      notes: "",
    },
  });
  const serviceId = watch("serviceId");
  const professionalId = watch("professionalId");

  useEffect(() => {
    void (async () => {
      try {
        const currentBusiness = businessId
          ? await getPublicBusiness(businessId)
          : await getMyBusiness();
        if (!currentBusiness) {
          throw new Error("No se encontró un negocio seleccionado.");
        }
        const currentBusinessId = currentBusiness.id;
        const [serviceData, professionalData] = await Promise.all([
          getPublicServices(currentBusinessId),
          getPublicProfessionals(currentBusinessId),
        ]);
        setResolvedBusinessId(currentBusinessId);
        setBusiness(currentBusiness);
        setServices(serviceData);
        setProfessionals(professionalData);
        setValue("serviceId", serviceData[0]?.id ?? "");
        setValue("professionalId", professionalData[0]?.id ?? "");
      } catch (loadError) {
        const message =
          loadError instanceof Error ? loadError.message.toLowerCase() : "";
        setError(
          message.includes("row-level security") ||
            message.includes("permission")
            ? "La página pública todavía no está habilitada en Supabase. Ejecutá el archivo supabase/public-business.sql en el SQL Editor."
            : businessId
              ? "No pudimos cargar la información de este negocio. Verificá que el identificador de la URL sea correcto."
              : "No hay un negocio seleccionado para mostrar. Abrí esta página desde una cuenta con un negocio creado.",
        );
      } finally {
        setIsLoading(false);
      }
    })();
  }, [businessId]);

  const selectedService = useMemo(
    () => services.find((service) => service.id === serviceId),
    [serviceId, services],
  );
  const content = business
    ? getBusinessPageContent(business)
    : getBusinessPageContent({ id: "", business_type: "", name: "" });

  async function handleBooking(values: BookingFormValues) {
    if (!business || !resolvedBusinessId || !selectedService) return;

    try {
      setIsSaving(true);
      setError("");
      setSuccess("");
      const start = new Date(`${values.date}T${values.time}:00`);
      const end = new Date(
        start.getTime() + selectedService.duration_minutes * 60 * 1000,
      );
      if (start.getTime() < Date.now()) {
        setError("Elegí un horario futuro para solicitar el turno.");
        return;
      }
      await requestPublicAppointment({
        business_id: resolvedBusinessId,
        client_name: values.name,
        client_phone: values.phone,
        client_email: values.email,
        service_id: selectedService.id,
        professional_id: professionalId || null,
        starts_at: start.toISOString(),
        ends_at: end.toISOString(),
        price: selectedService.price,
        notes: values.notes,
      });
      setSuccess(
        "Recibimos tu solicitud. El negocio se pondrá en contacto para confirmarla.",
      );
      reset({
        ...values,
        name: "",
        phone: "",
        email: "",
        date: "",
        time: "",
        notes: "",
      });
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "No pudimos solicitar el turno.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading)
    return (
      <main className={styles.state}>Cargando la página del negocio...</main>
    );
  if (!business)
    return (
      <main className={styles.state}>{error || "Negocio no encontrado."}</main>
    );

  return (
    <div
      className={styles.site}
      style={
        { "--brand": business.primary_color || "#39714d" } as CSSProperties
      }
    >
      <header className={styles.navbar}>
        <a
          className={styles.logo}
          href="#inicio"
          onClick={() => setMenuOpen(false)}
        >
          <span>{business.name.charAt(0).toUpperCase()}</span>
          {business.name}
        </a>
        <button
          className={styles.menuButton}
          type="button"
          aria-label="Abrir menú"
          onClick={() => setMenuOpen((current) => !current)}
        >
          {menuOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
        <nav className={`${styles.navLinks} ${menuOpen ? styles.navOpen : ""}`}>
          <a href="#servicios" onClick={() => setMenuOpen(false)}>
            Servicios
          </a>
          <a href="#nosotros" onClick={() => setMenuOpen(false)}>
            Quiénes somos
          </a>
          <a
            className={styles.navCta}
            href="#turno"
            onClick={() => setMenuOpen(false)}
          >
            Pedir turno <ArrowRight size={16} />
          </a>
        </nav>
      </header>

      <main>
        <section className={styles.hero} id="inicio">
          <div className={styles.heroCopy}>
            <p className={styles.kicker}>
              <Sparkles size={15} /> {content.heroKicker}
            </p>
            <h1>{content.heroTitle}</h1>
            <p className={styles.heroText}>{content.heroDescription}</p>
            <a className={styles.primaryButton} href="#turno">
              Reservar mi turno <ArrowRight size={17} />
            </a>
            <div className={styles.heroDetails}>
              {business.address && (
                <span>
                  <MapPin size={16} /> {business.address}
                </span>
              )}
              {business.phone && (
                <span>
                  <Phone size={16} /> {business.phone}
                </span>
              )}
            </div>
          </div>
          <div className={styles.heroVisual} aria-hidden="true">
            <div className={styles.heroOrb} />
            <span className={styles.heroStamp}>
              {content.heroStampTop}
              <br />
              <b>{content.heroStampBottom}</b>
            </span>
          </div>
        </section>

        <section className={styles.section} id="servicios">
          <div className={styles.sectionHeading}>
            <p className={styles.kicker}>{content.servicesKicker}</p>
            <h2>{content.servicesTitle}</h2>
          </div>
          <div className={styles.serviceGrid}>
            {services.map((service, index) => (
              <article className={styles.serviceCard} key={service.id}>
                <span className={styles.serviceNumber}>0{index + 1}</span>
                <h3>{service.name}</h3>
                <p>
                  {service.description ||
                    "Un servicio pensado para vos, con atención y dedicación."}
                </p>
                <div className={styles.serviceMeta}>
                  <span>
                    <Clock3 size={15} /> {service.duration_minutes} min
                  </span>
                  <strong>
                    {formatCurrency(service.price, business.currency_code)}
                  </strong>
                </div>
              </article>
            ))}
          </div>
        </section>

        {content.aboutVisible && (
          <section className={styles.about} id="nosotros">
            <div className={styles.aboutMark}>
              {business.name.charAt(0).toUpperCase()}
            </div>
            <div>
              <p className={styles.kicker}>{content.aboutKicker}</p>
              <h2>{content.aboutTitle}</h2>
              <p>{content.aboutDescription}</p>
            </div>
          </section>
        )}

        <section className={styles.bookingSection} id="turno">
          <div className={styles.bookingIntro}>
            <p className={styles.kicker}>{content.bookingKicker}</p>
            <h2>{content.bookingTitle}</h2>
            <p>{content.bookingDescription}</p>
            <div className={styles.bookingNote}>
              <CalendarDays size={20} />
              <span>{content.bookingNote}</span>
            </div>
          </div>
          <form
            className={styles.bookingForm}
            onSubmit={(event) => void handleSubmit(handleBooking)(event)}
          >
            {error && <p className={styles.formError}>{error}</p>}
            {success && <p className={styles.formSuccess}>{success}</p>}
            <div className={styles.formRow}>
              <label>
                Nombre completo
                <input
                  {...register("name", {
                    required: "Ingresá tu nombre.",
                    minLength: {
                      value: 2,
                      message: "Ingresá al menos 2 caracteres.",
                    },
                    maxLength: {
                      value: 80,
                      message: "El nombre es demasiado largo.",
                    },
                  })}
                  placeholder="Tu nombre"
                />
                {errors.name && (
                  <small className={styles.fieldError}>
                    {errors.name.message}
                  </small>
                )}
              </label>
              <label>
                Teléfono
                <input
                  {...register("phone", {
                    required: "Ingresá tu teléfono.",
                    pattern: {
                      value: /^[0-9+()\s-]{7,20}$/,
                      message: "Ingresá un teléfono válido.",
                    },
                  })}
                  placeholder="11 5555 4444"
                />
                {errors.phone && (
                  <small className={styles.fieldError}>
                    {errors.phone.message}
                  </small>
                )}
              </label>
            </div>
            <label>
              Email <span>(opcional)</span>
              <input
                type="email"
                {...register("email", {
                  pattern: {
                    value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                    message: "Ingresá un email válido.",
                  },
                })}
                placeholder="tu@email.com"
              />
              {errors.email && (
                <small className={styles.fieldError}>
                  {errors.email.message}
                </small>
              )}
            </label>
            <label>
              Servicio
              <select
                {...register("serviceId", { required: "Elegí un servicio." })}
              >
                <option value="">Elegí un servicio</option>
                {services.map((service) => (
                  <option value={service.id} key={service.id}>
                    {service.name} · {service.duration_minutes} min
                  </option>
                ))}
              </select>
              {errors.serviceId && (
                <small className={styles.fieldError}>
                  {errors.serviceId.message}
                </small>
              )}
            </label>
            {professionals.length > 0 && (
              <label>
                Profesional
                <select {...register("professionalId")}>
                  <option value="">Cualquier profesional</option>
                  {professionals.map((professional) => (
                    <option value={professional.id} key={professional.id}>
                      {professional.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className={styles.formRow}>
              <label>
                Fecha
                <input
                  type="date"
                  min={today}
                  {...register("date", {
                    required: "Elegí una fecha.",
                    validate: (value) =>
                      value >= today || "La fecha debe ser hoy o posterior.",
                  })}
                />
                {errors.date && (
                  <small className={styles.fieldError}>
                    {errors.date.message}
                  </small>
                )}
              </label>
              <label>
                Hora
                <input
                  type="time"
                  {...register("time", {
                    required: "Elegí un horario.",
                    validate: (value) => {
                      const selectedDate = getValues("date");
                      return (
                        selectedDate !== today ||
                        value >= new Date().toTimeString().slice(0, 5) ||
                        "Elegí un horario futuro."
                      );
                    },
                  })}
                />
                {errors.time && (
                  <small className={styles.fieldError}>
                    {errors.time.message}
                  </small>
                )}
              </label>
            </div>
            <label>
              Mensaje <span>(opcional)</span>
              <textarea
                rows={3}
                {...register("notes", {
                  maxLength: {
                    value: 500,
                    message: "El mensaje no puede superar 500 caracteres.",
                  },
                })}
                placeholder="¿Hay algo que quieras contarnos?"
              />
              {errors.notes && (
                <small className={styles.fieldError}>
                  {errors.notes.message}
                </small>
              )}
            </label>
            <button
              className={styles.submitButton}
              type="submit"
              disabled={isSaving || services.length === 0}
            >
              {isSaving ? "Enviando solicitud..." : "Solicitar turno"}{" "}
              <ArrowRight size={17} />
            </button>
          </form>
        </section>
      </main>

      <footer className={styles.footer}>
        <div>
          <a className={styles.logo} href="#inicio">
            <span>{business.name.charAt(0).toUpperCase()}</span>
            {business.name}
          </a>
          <p>{content.footerTagline}</p>
        </div>
        <div className={styles.footerContact}>
          {business.address && (
            <span>
              <MapPin size={15} /> {business.address}
            </span>
          )}
          {business.phone && (
            <span>
              <Phone size={15} /> {business.phone}
            </span>
          )}
        </div>
        <small>
          © {new Date().getFullYear()} {business.name}. Todos los derechos
          reservados.
        </small>
      </footer>
    </div>
  );
}
