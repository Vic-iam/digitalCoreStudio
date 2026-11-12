import { useEffect, useMemo, useState, type CSSProperties } from "react";
import {
  ArrowRight,
  CalendarDays,
  ChevronDown,
  Clock3,
  Home,
  MapPin,
  MessageCircle,
  Menu,
  Phone,
  Sparkles,
  UserRound,
  X,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { useParams } from "react-router";
import { getPublicBusyRanges, requestPublicAppointment } from "../../services/appointments.service";
import { getPublicBusiness } from "../../services/businesses.service";
import { getPublicProfessionals, type PublicProfessional } from "../../services/professionals.service";
import { getPublicServices } from "../../services/services.service";
import type { Business, Service } from "../../types";
import { formatCurrency } from "../../lib/currency";
import { getScheduleForDate } from "../../lib/working-hours";
import { applyBusinessBranding } from "../../lib/branding";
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
  | "logo_url"
  | "primary_color"
  | "secondary_color"
  | "background_color"
  | "text_color"
  | "title_color"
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

function localTodayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function normalizeSearchText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase();
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function buildWhatsappUrl(phone: string | null, message: string) {
  const normalizedPhone = phone?.trim().replace(/^00/, "+") ?? "";
  const digits = normalizedPhone.replace(/\D/g, "");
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
  const [professionals, setProfessionals] = useState<PublicProfessional[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [whatsappUrl, setWhatsappUrl] = useState("");
  const [busyRanges, setBusyRanges] = useState<BusyRange[]>([]);
  const [isLoadingAvailability, setIsLoadingAvailability] = useState(false);
  const [bookingStep, setBookingStep] = useState<1 | 2 | 3>(1);
  const [serviceSearch, setServiceSearch] = useState("");
  const [nowTimestamp, setNowTimestamp] = useState(() => Date.now());
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const date = new Date();
    return new Date(date.getFullYear(), date.getMonth(), 1);
  });

  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowTimestamp(Date.now());
    }, 10000);
    return () => window.clearInterval(interval);
  }, []);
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
  const selectedTime = watch("time");

  const calendarDays = useMemo(() => {
    const firstDay = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
    const lastDay = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0);
    const leadingDays = (firstDay.getDay() + 6) % 7;
    return Array.from({ length: leadingDays + lastDay.getDate() }, (_, index) => {
      if (index < leadingDays) return null;
      return new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), index - leadingDays + 1);
    });
  }, [calendarMonth]);

  function dateKey(value: Date) {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
  }

  function chooseDate(value: Date) {
    setValue("date", dateKey(value), { shouldValidate: true });
    setValue("time", "", { shouldValidate: false });
    setBookingStep(2);
  }

  function handleBookingChoiceChange() {
    setValue("time", "", { shouldValidate: false });
    setBookingStep(selectedDate && bookingStep > 1 ? 2 : 1);
    setError("");
    setSuccess("");
    setWhatsappUrl("");
  }

  function chooseService(serviceId: string) {
    setValue("serviceId", serviceId, { shouldValidate: true });
    handleBookingChoiceChange();
    document.getElementById("turno")?.scrollIntoView({ behavior: "auto" });
  }

  useEffect(() => {
    applyBusinessBranding(business);
  }, [business]);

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
        sessionStorage.setItem(
          "agenda-public-business-path",
          `/publicidad/${currentBusiness.public_slug ?? currentBusiness.id}`,
        );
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
  const visibleServices = useMemo(() => {
    const search = normalizeSearchText(serviceSearch.trim());
    return services
      .map((service, index) => ({ service, index }))
      .filter(({ service }) =>
        normalizeSearchText(`${service.name} ${service.description ?? ""}`).includes(search),
      );
  }, [serviceSearch, services]);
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
    const bookingDuration = selectedService.duration_minutes > 0 ? selectedService.duration_minutes : 30;
    for (let minutes = opening; minutes + bookingDuration <= closing; minutes += 30) {
      const value = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
      const start = new Date(`${selectedDate}T${value}:00`);
      const end = new Date(start.getTime() + bookingDuration * 60000);
      const busy = busyRanges.find((range) => new Date(range.starts_at).getTime() < end.getTime() && new Date(range.ends_at).getTime() > start.getTime());
      const isPast = start.getTime() < nowTimestamp;
      const disabled = Boolean(busy) || isPast;

      options.push({
        value,
        label: busy
          ? `${value} - ${busy.kind === "break" ? "Pausa" : "Reservado"}`
          : isPast
            ? `${value} - Pasado`
            : `${value} - Disponible`,
        disabled,
        reason: busy?.kind ?? (isPast ? "past" : undefined),
      });
    }
    return options;
  }, [business, busyRanges, selectedDate, selectedService, nowTimestamp]);

  useEffect(() => {
    if (!business || !selectedDate) return;
    let isCurrentRequest = true;
    const from = new Date(`${selectedDate}T00:00:00`).toISOString();
    const to = new Date(`${selectedDate}T23:59:59`).toISOString();
    void (async () => {
      try {
        setIsLoadingAvailability(true);
        const ranges = await getPublicBusyRanges(business.id, from, to, professionalId || null);
        if (isCurrentRequest) setBusyRanges(ranges);
      } catch (availabilityError) {
        if (!isCurrentRequest) return;
        setBusyRanges([]);
        setError(availabilityError instanceof Error ? availabilityError.message : "No se pudo consultar la disponibilidad.");
      } finally {
        if (isCurrentRequest) setIsLoadingAvailability(false);
      }
    })();
    return () => {
      isCurrentRequest = false;
    };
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
      const bookingDuration = selectedService.duration_minutes > 0 ? selectedService.duration_minutes : 30;
      const end = new Date(
        start.getTime() + bookingDuration * 60 * 1000,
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
        {
          "--brand": business.primary_color || "#102a43",
          "--secondary": business.secondary_color || "#285273",
          "--page-background": business.background_color || "#ffffff",
          "--text": business.text_color || "#17324d",
          "--title": business.title_color || business.primary_color || "#102a43",
        } as CSSProperties
      }
    >
      <header className={styles.navbar}>
        <a
          className={styles.logo}
          href="#inicio"
          onClick={() => setMenuOpen(false)}
        >
          <span>
            {business.logo_url ? (
              <img src={business.logo_url} alt="" />
            ) : (
              business.name.charAt(0).toUpperCase()
            )}
          </span>
          {business.name}
        </a>
        <button
          className={styles.menuButton}
          type="button"
          aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"}
          aria-expanded={menuOpen}
          aria-controls="public-navigation"
          onClick={() => setMenuOpen((current) => !current)}
        >
          {menuOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
        <nav id="public-navigation" className={`${styles.navLinks} ${menuOpen ? styles.navOpen : ""}`}>
          <a href="#inicio" onClick={() => setMenuOpen(false)}>
            <Home size={15} /> Inicio
          </a>
          <a href="#servicios" onClick={() => setMenuOpen(false)}>
            Servicios
          </a>
          <a href="#nosotros" onClick={() => setMenuOpen(false)}>
            Quiénes somos
          </a>
          <a
            href="/login"
          >
            Acceso al staff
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
            <div className={styles.heroActions}>
              <a className={styles.primaryButton} href="#turno">
                Reservar mi turno <ArrowRight size={17} />
              </a>
              <a className={styles.secondaryButton} href="#servicios">
                Ver servicios
              </a>
            </div>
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
          <div className={styles.heroVisual}>
            <img
              className={styles.heroImage}
              src={content.heroImageUrl}
              alt={`Imagen de ${business.name}`}
              onError={(event) => {
                const target = event.currentTarget;
                const fallbackUrl = "https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=1100&q=82";
                if (target.src !== fallbackUrl) {
                  target.src = fallbackUrl;
                }
              }}
            />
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
            <p className={styles.servicesIntro}>
              Todo lo que necesitás, con atención clara y profesionales que se ocupan de cada detalle.
            </p>
          </div>
          {services.length > 6 && (
            <label className={styles.serviceSearch}>
              <span>Buscá un servicio por nombre o descripción</span>
              <input
                type="search"
                value={serviceSearch}
                onChange={(event) => setServiceSearch(event.target.value)}
                placeholder="Ej.: consulta, baño, corte"
              />
            </label>
          )}
          <div className={styles.serviceGrid}>
            {visibleServices.map(({ service, index }) => (
              <article className={styles.serviceCard} key={service.id}>
                <span className={styles.serviceNumber}>
                  {String(index + 1).padStart(2, "0")}
                </span>
                <h3>{service.name}</h3>
                <p>
                  {service.description ||
                    "Un servicio pensado para vos, con atención y dedicación."}
                </p>
                <div className={styles.serviceMeta}>
                  <span>
                    <Clock3 size={15} /> {service.duration_minutes > 0 ? `${service.duration_minutes} min` : "Sin tiempo estimado"}
                  </span>
                  <strong>
                    {formatCurrency(service.price, business.currency_code)}
                  </strong>
                </div>
                <button
                  className={styles.serviceCardButton}
                  type="button"
                  onClick={() => chooseService(service.id)}
                >
                  Elegir y pedir turno
                </button>
              </article>
            ))}
            {services.length > 0 && visibleServices.length === 0 && (
              <p className={styles.noServicesFound}>
                No encontramos servicios con esa búsqueda.
              </p>
            )}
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
              <div className={styles.aboutDetails}>
                <span><strong>{business.name}</strong><small>{business.business_type || "Atención profesional"}</small></span>
                {business.address && <span><MapPin size={16} /><small>{business.address}</small></span>}
                {business.phone && <span><Phone size={16} /><small>{business.phone}</small></span>}
              </div>
              <a className={styles.aboutLink} href="#turno" onClick={() => setMenuOpen(false)}>
                Conocé nuestros turnos <ArrowRight size={16} />
              </a>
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
                    <MessageCircle size={17} /> Enviar solicitud por WhatsApp
                  </a>
                ) : (
                  <p className={styles.whatsappHint}>
                    El negocio todavía no tiene un teléfono configurado para WhatsApp.
                  </p>
                )}
              </div>
            )}
            <div className={styles.bookingChoices}>
              <label className={styles.bookingChoice}>
                <span className={styles.bookingChoiceLabel}>
                  <span className={styles.bookingChoiceIcon} aria-hidden="true"><Sparkles size={17} /></span>
                  <span className={styles.bookingChoiceCopy}>Servicio<small>Consulta y tratamiento</small></span>
                </span>
                <span className={styles.bookingSelectWrap}>
                  <select {...register("serviceId", { required: "Elegí un servicio.", onChange: handleBookingChoiceChange })}>
                    <option value="">Elegí un servicio</option>
                    {services.map((service) => (
                      <option value={service.id} key={service.id}>
                        {service.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={17} aria-hidden="true" />
                </span>
                {selectedService && (
                  <span className={styles.serviceSelectionMeta}>
                    <span><Clock3 size={14} />{selectedService.duration_minutes > 0 ? `${selectedService.duration_minutes} min` : "Duración a confirmar"}</span>
                    <strong>{formatCurrency(selectedService.price, business?.currency_code ?? "ARS")}</strong>
                  </span>
                )}
              </label>
              <label className={styles.bookingChoice}>
                <span className={styles.bookingChoiceLabel}>
                  <span className={styles.bookingChoiceIcon} aria-hidden="true"><UserRound size={17} /></span>
                  <span className={styles.bookingChoiceCopy}>Profesional<small>Opcional, según disponibilidad</small></span>
                </span>
                <span className={styles.bookingSelectWrap}>
                  <select {...register("professionalId", { onChange: handleBookingChoiceChange })} disabled={professionals.length === 0}>
                    <option value="">
                      {professionals.length > 0 ? "Cualquier profesional" : "Sin profesionales disponibles"}
                    </option>
                    {professionals.map((professional) => (
                      <option value={professional.id} key={professional.id}>{professional.name}</option>
                    ))}
                  </select>
                  <ChevronDown size={17} aria-hidden="true" />
                </span>
                <span className={styles.bookingChoiceHint}>
                  {professionals.length > 0
                    ? "Si elegís cualquiera, te mostraremos más horarios."
                    : "El negocio todavía no publicó profesionales para reservar."}
                </span>
              </label>
            </div>
            <div className={styles.bookingSteps} aria-label="Pasos para solicitar un turno">
              {["Fecha", "Horario", "Tus datos"].map((label, index) => (
                <div className={bookingStep === index + 1 ? styles.bookingStepActive : styles.bookingStep} key={label}>
                  <span>{index + 1}</span>{label}
                </div>
              ))}
            </div>
            {bookingStep === 1 && (
              <div className={styles.bookingStepPanel} key="booking-date-step">
                <div className={styles.calendarHeader}>
                  <button type="button" className={styles.calendarArrow} onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1))} aria-label="Mes anterior">‹</button>
                  <strong>{calendarMonth.toLocaleDateString("es-AR", { month: "long", year: "numeric" })}</strong>
                  <button type="button" className={styles.calendarArrow} onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1))} aria-label="Mes siguiente">›</button>
                </div>
                <div className={styles.calendarWeekdays}>
                  {['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'].map((day) => <span key={day}>{day}</span>)}
                </div>
                <div className={styles.calendarGrid}>
                  {calendarDays.map((day, index) => day ? (
                    <button
                      type="button"
                      key={dateKey(day)}
                      className={selectedDate === dateKey(day) ? styles.calendarDaySelected : styles.calendarDay}
                      disabled={dateKey(day) < localTodayKey()}
                      onClick={() => chooseDate(day)}
                    >
                      {day.getDate()}
                    </button>
                  ) : <span className={styles.calendarEmpty} key={`empty-${index}`} />)}
                </div>
                <p className={styles.calendarHint}>Elegí un día para consultar los horarios disponibles.</p>
              </div>
            )}
            {bookingStep === 2 && (
              <div className={styles.bookingStepPanel} key="booking-time-step">
                <div className={styles.selectedBookingSummary}>
                  <span><CalendarDays size={16} /> {new Date(`${selectedDate}T12:00:00`).toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" })}</span>
                  <button type="button" onClick={() => setBookingStep(1)}>Cambiar fecha</button>
                </div>
                {isLoadingAvailability ? <p className={styles.calendarHint}>Consultando disponibilidad...</p> : publicTimeOptions.filter((option) => !option.disabled).length > 0 ? (
                  <div className={styles.timeGrid}>
                    {publicTimeOptions.filter((option) => !option.disabled).map((option) => (
                      <button type="button" key={option.value} className={styles.timeOption} onClick={() => { setValue("time", option.value, { shouldValidate: true }); setBookingStep(3); }}>
                        <Clock3 size={15} /> {option.value}
                      </button>
                    ))}
                  </div>
                ) : <p className={styles.calendarHint}>No hay horarios disponibles para este día. Probá con otra fecha.</p>}
              </div>
            )}
            {bookingStep === 3 && (
              <div className={styles.bookingStepPanel} key="booking-details-step">
                <div className={styles.selectedBookingSummary}>
                  <span><CalendarDays size={16} /> {selectedDate} · <Clock3 size={16} /> {watch("time")}</span>
                  <button type="button" onClick={() => setBookingStep(2)}>Cambiar horario</button>
                </div>
                <div className={styles.formRow}>
                  <label>
                    Nombre completo
                    <input {...register("name", { required: "Ingresá tu nombre.", minLength: { value: 2, message: "Ingresá al menos 2 caracteres." }, maxLength: { value: 80, message: "El nombre es demasiado largo." } })} placeholder="Tu nombre" />
                    {errors.name && <small className={styles.fieldError}>{errors.name.message}</small>}
                  </label>
                  <label>
                    Teléfono
                    <input {...register("phone", { required: "Ingresá tu teléfono.", pattern: { value: /^[0-9+()\s-]{7,20}$/, message: "Ingresá un teléfono válido." } })} placeholder="11 5555 4444" />
                    {errors.phone && <small className={styles.fieldError}>{errors.phone.message}</small>}
                  </label>
                </div>
                <label>
                  Email <span>(opcional)</span>
                  <input type="email" {...register("email", { pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: "Ingresá un email válido." } })} placeholder="tu@email.com" />
                  {errors.email && <small className={styles.fieldError}>{errors.email.message}</small>}
                </label>
                <label>
                  Mensaje <span>(opcional)</span>
                  <textarea rows={3} {...register("notes", { maxLength: { value: 500, message: "El mensaje no puede superar 500 caracteres." } })} placeholder="¿Hay algo que quieras contarnos?" />
                  {errors.notes && <small className={styles.fieldError}>{errors.notes.message}</small>}
                </label>
              </div>
            )}
            {selectedDate && selectedTime && bookingStep === 3 && (
              <button
                className={styles.submitButton}
                type="submit"
                disabled={isSaving || services.length === 0}
              >
                {isSaving ? "Enviando solicitud..." : "Solicitar turno"}{" "}
                <ArrowRight size={17} />
              </button>
            )}
          </form>
        </section>
      </main>

      <footer className={styles.footer}>
        <div>
          <a className={styles.logo} href="#inicio">
            <span>
              {business.logo_url ? (
                <img src={business.logo_url} alt="" />
              ) : (
                business.name.charAt(0).toUpperCase()
              )}
            </span>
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
