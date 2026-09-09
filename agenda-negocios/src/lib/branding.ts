type BusinessBranding = {
  name: string;
  logoUrl?: string | null;
  primaryColor?: string | null;
};

const fallbackIconUrl = "/favicon.svg";

function createInitialIcon(name: string, color: string) {
  const initial = name.trim().charAt(0).toUpperCase() || "A";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${color}"/><text x="32" y="43" fill="white" font-family="Arial,sans-serif" font-size="36" font-weight="700" text-anchor="middle">${initial}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function getIconLink(rel: string) {
  let link = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!link) {
    link = document.createElement("link");
    link.rel = rel;
    document.head.appendChild(link);
  }
  return link;
}

export function applyBusinessBranding(business: BusinessBranding | null) {
  if (!business) {
    document.title = "Digital Studio Core";
    getIconLink("icon").href = fallbackIconUrl;
    getIconLink("apple-touch-icon").href = fallbackIconUrl;
    return;
  }

  const color = business.primaryColor || "#102a43";
  const iconUrl = business.logoUrl?.trim() || createInitialIcon(business.name, color);
  document.title = business.name;
  getIconLink("icon").href = iconUrl;
  getIconLink("apple-touch-icon").href = iconUrl;
}