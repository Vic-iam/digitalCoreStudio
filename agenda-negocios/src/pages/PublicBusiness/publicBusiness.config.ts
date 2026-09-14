import type { Business } from "../../types";

type BusinessPageContent = {
  heroImageUrl?: string;
  heroKicker?: string;
  heroTitle?: string;
  heroDescription?: string;
  heroStampTop?: string;
  heroStampBottom?: string;
  servicesKicker?: string;
  servicesTitle?: string;
  aboutVisible?: boolean;
  aboutKicker?: string;
  aboutTitle?: string;
  aboutDescription?: string;
  bookingKicker?: string;
  bookingTitle?: string;
  bookingDescription?: string;
  bookingNote?: string;
  footerTagline?: string;
};

const defaultContent: Required<BusinessPageContent> = {
  heroImageUrl:
    "https://images.unsplash.com/photo-1556761175-b413da4baf72?auto=format&fit=crop&w=1100&q=82",
  heroKicker: "Atención profesional",
  heroTitle: "Elegí el servicio que necesitás.",
  heroDescription:
    "Conocé nuestros servicios y solicitá un turno de forma simple.",
  heroStampTop: "Tu turno",
  heroStampBottom: "empieza acá",
  servicesKicker: "Lo que hacemos",
  servicesTitle: "Servicios disponibles",
  aboutVisible: true,
  aboutKicker: "Quiénes somos",
  aboutTitle: "Atención pensada para vos.",
  aboutDescription:
    "Conocé nuestro equipo y encontrá el servicio adecuado para tu próxima visita.",
  bookingKicker: "Reservas",
  bookingTitle: "Solicitá tu turno",
  bookingDescription:
    "Completá tus datos y elegí el servicio que necesitás. Te contactaremos para confirmar la disponibilidad.",
  bookingNote:
    "Las solicitudes quedan pendientes hasta ser confirmadas por el negocio.",
  footerTagline: "Atención simple, cuando la necesitás.",
};

const businessTypeContent: Record<string, BusinessPageContent> = {
  veterinaria: {
    heroImageUrl: "https://images.unsplash.com/photo-1576201836106-db1758fd1c97?auto=format&fit=crop&w=1100&q=82",
    heroKicker: "Cuidado veterinario",
    heroTitle: "Cuidamos a quienes son parte de tu familia.",
    heroDescription: "Encontrá atención veterinaria confiable y reservá la próxima visita de tu mascota.",
    heroStampTop: "Bienestar",
    heroStampBottom: "animal",
    servicesTitle: "Atención para tu mascota",
    aboutTitle: "Un equipo para acompañarlos en cada etapa.",
    bookingTitle: "Reservá una consulta",
    bookingDescription: "Contanos los datos de tu mascota y elegí el servicio que necesitás.",
    footerTagline: "Cuidamos su salud con dedicación.",
  },
  peluqueria: {
    heroImageUrl: "https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=1100&q=82",
    heroKicker: "Estilo y cuidado",
    heroTitle: "Un momento para vos, hecho a tu medida.",
    heroDescription: "Elegí tu próximo servicio y disfrutá una atención pensada para que te sientas increíble.",
    heroStampTop: "Tu tiempo",
    heroStampBottom: "importa",
    servicesTitle: "Elegí cómo querés sentirte hoy.",
    aboutTitle: "Un equipo que disfruta cuidar cada detalle.",
    footerTagline: "Momentos pensados para vos.",
  },
  "centro de belleza": {
    heroImageUrl: "https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=1100&q=82",
    heroKicker: "Belleza y bienestar",
    heroTitle: "Tu bienestar también merece un turno.",
    heroDescription: "Descubrí tratamientos y servicios para regalarte el tiempo que necesitás.",
    heroStampTop: "Cuidado",
    heroStampBottom: "para vos",
    servicesTitle: "Tratamientos y servicios",
    bookingTitle: "Reservá tu visita",
    footerTagline: "Cuidarte también es prioridad.",
  },
  consultorio: {
    heroImageUrl: "https://images.unsplash.com/photo-1629909613654-28e377c37b09?auto=format&fit=crop&w=1100&q=82",
    heroKicker: "Atención profesional",
    heroTitle: "Tu salud, con la atención que necesitás.",
    heroDescription: "Consultá nuestros servicios y solicitá un turno con profesionales de confianza.",
    heroStampTop: "Tu salud",
    heroStampBottom: "primero",
    servicesTitle: "Especialidades y consultas",
    aboutTitle: "Un espacio para atenderte mejor.",
    bookingTitle: "Solicitá una consulta",
    footerTagline: "Atención profesional y cercana.",
  },
  barberia: {
    heroImageUrl: "https://images.unsplash.com/photo-1503951914875-452162b0f3f1?auto=format&fit=crop&w=1100&q=82",
    heroKicker: "Barbería",
    heroTitle: "Tu próximo look empieza acá.",
    heroDescription: "Elegí tu servicio y reservá un momento para renovar tu estilo.",
    heroStampTop: "Corte",
    heroStampBottom: "y estilo",
    servicesTitle: "Servicios de barbería",
    aboutTitle: "Estilo, precisión y buena atención.",
    footerTagline: "Tu estilo, bien atendido.",
  },
  taller: {
    heroImageUrl: "https://images.unsplash.com/photo-1486006920555-c77dce18193b?auto=format&fit=crop&w=1100&q=82",
    heroKicker: "Servicio técnico",
    heroTitle: "Ponemos tu vehículo a punto.",
    heroDescription: "Consultá nuestros servicios y coordiná una visita al taller.",
    heroStampTop: "Cuidado",
    heroStampBottom: "en marcha",
    servicesTitle: "Servicios para tu vehículo",
    aboutTitle: "Experiencia para que sigas adelante.",
    bookingTitle: "Coordiná una visita",
    footerTagline: "Tu vehículo, en buenas manos.",
  },
  academia: {
    heroImageUrl: "https://images.unsplash.com/photo-1524178232363-1fb2b075b655?auto=format&fit=crop&w=1100&q=82",
    heroKicker: "Aprendizaje",
    heroTitle: "Tu próximo aprendizaje empieza acá.",
    heroDescription: "Conocé nuestras propuestas y reservá tu lugar en la actividad que te interesa.",
    heroStampTop: "Tiempo",
    heroStampBottom: "para aprender",
    servicesTitle: "Cursos y actividades",
    aboutTitle: "Un espacio para crecer y compartir.",
    bookingTitle: "Reservá tu lugar",
    footerTagline: "Aprender también es avanzar.",
  },
  "reparacion y accesorios para celulares": {
    heroImageUrl: "https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=1100&q=82",
    heroKicker: "Servicio técnico para celulares",
    heroTitle: "Devolvemos la vida a tu celular.",
    heroDescription: "Diagnosticamos y reparamos tu equipo con atención clara y soluciones confiables.",
    heroStampTop: "Tu equipo",
    heroStampBottom: "en buenas manos",
    servicesTitle: "Reparaciones y diagnóstico",
    aboutTitle: "Soluciones para que vuelvas a estar conectado.",
    bookingTitle: "Solicitá una reparación",
    bookingDescription: "Elegí el servicio que necesitás y coordiná una visita para revisar tu equipo.",
    footerTagline: "Reparaciones confiables para seguir conectado.",
  },
};

const businessOverrides: Record<string, BusinessPageContent> = {
  // Configuración por UUID o slug del negocio:
  "4563ff7c-3237-454a-955b-ef91b5112f29": {
    heroImageUrl: "/publicidad/kotitas/kotitas.jpg",
  },
  ciaobella: {
    heroImageUrl: "https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=1100&q=82",
  },
  "ciao-bella": {
    heroImageUrl: "https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=1100&q=82",
  },
};

export function getBusinessPageContent(
  business: Pick<Business, "id" | "business_type" | "name"> & {
    logo_url?: string | null;
    public_slug?: string | null;
  },
) {
  const slugKey = business.public_slug?.trim().toLowerCase();
  const idKey = business.id?.trim();
  const nameKey = business.name?.trim().toLowerCase().replace(/\s+/g, "");

  const customContent =
    (idKey ? businessOverrides[idKey] : undefined) ??
    (slugKey ? businessOverrides[slugKey] : undefined) ??
    (nameKey ? businessOverrides[nameKey] : undefined) ??
    {};

  const normalizedType = business.business_type
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  const typeContent = businessTypeContent[normalizedType] ?? {};

  const heroImageUrl =
    (business.logo_url?.trim() || undefined) ??
    customContent.heroImageUrl ??
    typeContent.heroImageUrl ??
    defaultContent.heroImageUrl;

  return {
    ...defaultContent,
    ...typeContent,
    ...customContent,
    heroImageUrl,
    heroKicker:
      customContent.heroKicker ??
      typeContent.heroKicker ??
      business.business_type ??
      defaultContent.heroKicker,
    heroDescription:
      customContent.heroDescription ??
      typeContent.heroDescription ??
      `Descubrí todo lo que ${business.name} tiene preparado para acompañarte.`,
    aboutDescription:
      customContent.aboutDescription ??
      typeContent.aboutDescription ??
      `En ${business.name} creemos que una buena experiencia empieza mucho antes de tu turno. Te escuchamos y trabajamos para brindarte una atención de calidad.`,
  };
}
