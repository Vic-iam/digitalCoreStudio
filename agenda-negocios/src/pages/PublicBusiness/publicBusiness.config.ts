import type { Business } from "../../types";

type BusinessPageContent = {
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
  heroKicker: "Atención profesional",
  heroTitle: "Un momento para vos, hecho a tu medida.",
  heroDescription:
    "Descubrí todo lo que este negocio tiene preparado para que te sientas increíble.",
  heroStampTop: "Tu tiempo",
  heroStampBottom: "importa",
  servicesKicker: "Lo que hacemos",
  servicesTitle: "Elegí cómo querés sentirte hoy.",
  aboutVisible: true,
  aboutKicker: "Quiénes somos",
  aboutTitle: "Un equipo que disfruta cuidar cada detalle.",
  aboutDescription:
    "Creemos que una buena experiencia empieza mucho antes de tu turno. Te escuchamos, te asesoramos y trabajamos para que cada visita sea un momento que quieras repetir.",
  bookingKicker: "Tu próxima visita",
  bookingTitle: "Pedí tu turno",
  bookingDescription:
    "Completá tus datos y elegí el servicio que preferís. Te contactaremos para confirmar la disponibilidad.",
  bookingNote:
    "Las solicitudes quedan pendientes hasta ser confirmadas por el negocio.",
  footerTagline: "Momentos pensados para vos.",
};

const businessOverrides: Record<string, BusinessPageContent> = {
  // Agregá acá un bloque por negocio usando su UUID:
  // "uuid-del-negocio": {
  //   heroTitle: "Tu título personalizado",
  //   aboutVisible: false,
  // },
};

export function getBusinessPageContent(
  business: Pick<Business, "id" | "business_type" | "name">,
) {
  const customContent = businessOverrides[business.id] ?? {};

  return {
    ...defaultContent,
    ...customContent,
    heroKicker:
      customContent.heroKicker ??
      business.business_type ??
      defaultContent.heroKicker,
    heroDescription:
      customContent.heroDescription ??
      `Descubrí todo lo que ${business.name} tiene preparado para que te sientas increíble.`,
    aboutDescription:
      customContent.aboutDescription ??
      `En ${business.name} creemos que una buena experiencia empieza mucho antes de tu turno. Te escuchamos, te asesoramos y trabajamos para que cada visita sea un momento que quieras repetir.`,
  };
}
