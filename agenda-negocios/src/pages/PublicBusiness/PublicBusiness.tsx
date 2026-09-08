import { useEffect, useMemo, useState, type CSSProperties } from "react";
import {
  ArrowRight,
  CalendarDays,
  Clock3,
  MapPin,
  MessageCircle,
  Menu,
  Phone,
  Sparkles,
  X,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { useParams } from "react-router";
import { getPublicBusyRanges, requestPublicAppointment } from "../../services/appointments.service";
import { getPublicBusiness } from "../../services/businesses.service";
import { getPublicProfessionals } from "../../services/professionals.service";
import { getPublicServices } from "../../services/services.service";
import type { Business, Professional, Service } from "../../types";
import { formatCurrency } from "../../lib/currency";
import { getScheduleForDate } from "../../lib/working-hours";
import styles from "./PublicBusiness.module.css";
import { getBusinessPageContent } from "./publicBusiness.config";

type PublicBusinessData = Pick<
  Business,
  | "id"
  | "name"
  | "public_slug"
  | "business_type"
  | "phone"
  | "address"
  | "primary_color"
  | "currency_code"
  | "working_hours"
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

type BusyRange = { starts_at: string; ends_at: string; kind: "appointment" | "break" };

const today = new Date().toISOString().slice(0, 10);
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function buildWhatsappUrl(phone: string | null, message: string) {
  const digits = phone?.replace(/\D/g, "") ?? "";
  if (!digits) return "";
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export default function PublicBusiness() {
  const { businessSlug } = useParams();
  const [resolvedBusinessId, setResolvedBusinessId] = useState(
    businessSlug ?? "",
  );
  const [business, setBusiness] = useState<PublicBusinessData | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [professionals, setProfessionals] = useState<Professional[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [whatsappUrl, setWhatsappUrl] = useState("");
  const [busyRanges, setBusyRanges] = useState<BusyRange[]>([]);
  const [isLoadingAvailability, setIsLoadingAvailability] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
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
  const selectedDate = watch("date");

  useEffect(() => {
    void (async () => {
      try {
        if (!businessSlug) {
          throw new Error("Falta el identificador público del negocio.");
        }
        if (!uuidPattern.test(businessSlug) && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(businessSlug)) {
          throw new Error("El enlace público no contiene un identificador válido.");
        }

        const currentBusiness = await getPublicBusiness(businessSlug);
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
        setValue("professionalId", "");
      } catch (loadError) {
        const message =
          loadError instanceof Error ? loadError.message.toLowerCase() : "";
        setError(
          message.includes("row-level security") || message.includes("permission")
            ? "La página pública todavía no está habilitada en Supabase. Ejecutá supabase/public-business.sql en el SQL Editor."
            : loadError instanceof Error
              ? loadError.message
              : "No pudimos cargar la información de este negocio.",
        );
      } finally {
        setIsLoading(false);
      }
    })();
  }, [businessSlug, setValue]);

  const selectedService = useMemo(
    () => services.find((service) => service.id === serviceId),
    [serviceId, services],
  );
  const publicTimeOptions = useMemo(() => {
    if (!business || !selectedDate || !selectedService) return [];
    const schedule = getScheduleForDate(
      business.working_hours,
      new Date(`${selectedDate}T12:00:00`),
    );
    if (!schedule?.enabled) return [];
    const options: Array<{ value: string; label: string; disabled: boolean; reason?: string }> = [];
    const [openHour, openMinute] = schedule.open.split(":").map(Number);
    const [closeHour, closeMinute] = schedule.close.split(":").map(Number);
    const opening = openHour * 60 + openMinute;
    const closing = closeHour * 60 + closeMinute;
    for (let minutes = opening; minutes + selectedService.duration_minutes <= closing; minutes += 30) {
      const value = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
      const start = new Date(`${selectedDate}T${value}:00`);
      const end = new Date(start.getTime() + selectedService.duration_minutes * 60000);
      const busy = busyRanges.find((range) => new Date(range.starts_at).getTime() < end.getTime() && new Date(range.ends_at).getTime() > start.getTime());
      options.push({ value, label: busy ? `${value} - ${busy.kind === "break" ? "Pausa" : "Reservado"}` : `${value} - Disponible`, disabled: Boolean(busy), reason: busy?.kind });
    }
    return options;
  }, [business, busyRanges, selectedDate, selectedService]);

  useEffect(() => {
    if (!business || !selectedDate) return;
    const from = new Date(`${selectedDate}T00:00:00`).toISOString();
    const to = new Date(`${selectedDate}T23:59:59`).toISOString();
    void (async () => {
      try {
        setIsLoadingAvailability(true);
        setBusyRanges(await getPublicBusyRanges(business.id, from, to, professionalId || null));
      } catch (availabilityError) {
        setBusyRanges([]);
        setError(availabilityError instanceof Error ? availabilityError.message : "No se pudo consultar la disponibilidad.");
      } finally {
        setIsLoadingAvailability(false);
      }
    })();
  }, [business, professionalId, selectedDate]);
  const content = business
    ? getBusinessPageContent(business)
    : getBusinessPageContent({ id: "", business_type: "", name: "" });

  async function handleBooking(values: BookingFormValues) {
    if (!business || !resolvedBusinessId || !selectedService) return;

    try {
      setIsSaving(true);
      setError("");
      setSuccess("");
      setWhatsappUrl("");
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
      const whatsappMessage = [
        `Nuevo pedido de turno para ${business.name}`,
        `Cliente: ${values.name}`,
        `Teléfono: ${values.phone}`,
        `Correo: ${values.email || "No informado"}`,
        `Servicio: ${selectedService.name}`,
        `Profesional: ${professionals.find((professional) => professional.id === professionalId)?.name ?? "Sin profesional"}`,
        `Fecha y hora: ${new Date(start).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" })}`,
        `Descripción del servicio: ${selectedService.description || "Sin descripción"}`,
        `Pedido del cliente: ${values.notes || "Sin detalles adicionales"}`,
      ].join("\n");
      setWhatsappUrl(buildWhatsappUrl(business.phone, whatsappMessage));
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
      <main className={styles.loadingState}>
        <div className={styles.loadingContent} role="status" aria-label="Cargando">
          <span className={styles.loadingSpinner} aria-hidden="true" />
          <span>Cargando...</span>
        </div>
      </main>
    );
  if (!business)
    return (
      <main className={styles.state}>{error || "Negocio no encontrado."}</main>
    );

  return (
    <div
      className={styles.site}
      style={
        { "--brand": business.primary_color || "#102a43" } as CSSProperties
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
          <a
            className={styles.navCta}
            href="/login"
          >
            Acceso al equipo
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
            {success && (
              <div className={styles.formSuccessGroup}>
                <p className={styles.formSuccess}>{success}</p>
                {whatsappUrl ? (
                  <a
                    className={styles.whatsappButton}
                    href={whatsappUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <MessageCircle size={17} /> Avisar por WhatsApp
                  </a>
                ) : (
                  <p className={styles.whatsappHint}>
                    El negocio todavía no tiene un teléfono configurado para WhatsApp.
                  </p>
                )}
              </div>
            )}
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
            <label>
              Profesional <span>(opcional)</span>
              <select
                {...register("professionalId")}
                disabled={professionals.length === 0}
              >
                <option value="">
                  {professionals.length > 0
                    ? "Cualquier profesional"
                    : "No hay profesionales disponibles"}
                </option>
                {professionals.map((professional) => (
                  <option value={professional.id} key={professional.id}>
                    {professional.name}
                  </option>
                ))}
              </select>
              {professionals.length === 0 && (
                <small className={styles.fieldError}>
                  Este negocio todavía no tiene profesionales activos.
                </small>
              )}
            </label>
            <div className={styles.formRow}>
              <label>
                Fecha
                <span className={styles.dateTimeControl}>
                  <CalendarDays size={18} aria-hidden="true" />
                  <input
                    type="date"
                    min={today}
                    {...register("date", {
                      required: "Elegí una fecha.",
                      validate: (value) =>
                        value >= today || "La fecha debe ser hoy o posterior.",
                    })}
                  />
                </span>
                {errors.date && (
                  <small className={styles.fieldError}>
                    {errors.date.message}
                  </small>
                )}
              </label>
              <label>
                Hora
                <span className={styles.dateTimeControl}>
                  <Clock3 size={18} aria-hidden="true" />
                  <select
                    {...register("time", {
                      required: "Elegí un horario.",
                      validate: (value) =>
                        selectedDate !== today ||
                        value >= new Date().toTimeString().slice(0, 5) ||
                        "Elegí un horario futuro.",
                    })}
                    disabled={!selectedDate || isLoadingAvailability || publicTimeOptions.length === 0}
                  >
                    <option value="">
                      {isLoadingAvailability ? "Consultando disponibilidad..." : publicTimeOptions.length === 0 ? "No hay horarios disponibles" : "Elegí un horario"}
                    </option>
                    {publicTimeOptions.map((option) => (
                      <option value={option.value} key={option.value} disabled={option.disabled}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </span>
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
