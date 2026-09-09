export const currencyOptions = [
  { code: "ARS", label: "Peso argentino" },
  { code: "USD", label: "Dólar estadounidense" },
  { code: "EUR", label: "Euro" },
  { code: "MXN", label: "Peso mexicano" },
  { code: "COP", label: "Peso colombiano" },
  { code: "CLP", label: "Peso chileno" },
  { code: "PEN", label: "Sol peruano" },
  { code: "BRL", label: "Real brasileño" },
  { code: "UYU", label: "Peso uruguayo" },
  { code: "PYG", label: "Guaraní paraguayo" },
  { code: "VES", label: "Bolívar venezolano" },
] as const;

export type CurrencyCode = (typeof currencyOptions)[number]["code"];

export function formatCurrency(amount: number, currency: CurrencyCode = "ARS") {
  if (currency === "ARS") {
    return `${amount.toLocaleString("es-AR", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })}$`;
  }

  return amount.toLocaleString("es-AR", {
    style: "currency",
    currency,
    maximumFractionDigits: currency === "PYG" || currency === "CLP" ? 0 : 2,
  });
}
