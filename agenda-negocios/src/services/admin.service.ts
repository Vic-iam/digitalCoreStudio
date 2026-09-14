import { supabase } from "../lib/supabase";
import type { CurrencyCode } from "../lib/currency";

export type NewUserData = {
  email: string;
  password: string;
  fullName: string;
};

export type NewBusinessAccountData = NewUserData & {
  businessName: string;
  businessType: string;
  phone?: string;
  address?: string;
  logoUrl?: string;
  currencyCode?: CurrencyCode;
  primaryColor?: string;
  secondaryColor?: string;
  backgroundColor?: string;
  textColor?: string;
  titleColor?: string;
  workingHours?: WorkingHours;
};

export type WorkingHoursDay = {
  enabled: boolean;
  open: string;
  close: string;
};

export type WorkingHours = Record<string, WorkingHoursDay>;

export async function createBusinessAccount(account: NewBusinessAccountData) {
  const { data, error } = await supabase.functions.invoke("create-business-account", { body: account });
  if (error) {
    const response = "context" in error && error.context instanceof Response ? error.context : null;
    if (response) {
      try {
        const body = await response.json() as { error?: string };
        throw new Error(body.error ?? error.message);
      } catch (responseError) {
        if (responseError instanceof Error && responseError.message !== error.message) throw responseError;
      }
    }
    throw error;
  }
  if (data?.error) throw new Error(data.error);
  return data as {
    user: { id: string; email: string };
    business: { id: string; name: string; public_slug?: string | null };
  };
}

export async function getAdminBusinesses() {
  const { data, error } = await supabase.functions.invoke("manage-businesses", {
    body: { action: "list" },
  });
  if (error) throw normalizeAdminFunctionError(error);
  if (data?.error) throw new Error(data.error);
  return data.businesses as Array<{
    id: string;
    owner_email: string;
    name: string;
    business_type: string;
    phone: string | null;
    address: string | null;
    logo_url: string | null;
    currency_code: CurrencyCode;
    primary_color: string;
    secondary_color?: string;
    background_color?: string;
    text_color?: string;
    title_color?: string;
  }>;
}

export async function updateAdminBusiness(input: {
  id: string;
  email: string;
  name: string;
  businessType: string;
  phone: string;
  address: string;
  logoUrl?: string;
  currencyCode: CurrencyCode;
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  textColor: string;
  titleColor: string;
}) {
  const { data, error } = await supabase.functions.invoke("manage-businesses", {
    body: { ...input },
  });
  if (error) throw normalizeAdminFunctionError(error);
  if (data?.error) throw new Error(data.error);
  return data.business;
}

function normalizeAdminFunctionError(error: { message: string }) {
  if (error.message.toLowerCase().includes("failed to send a request")) {
    return new Error(
      "No se pudo conectar con manage-businesses. Desplegá la Edge Function manage-businesses en Supabase y verificá el secreto ADMIN_USER_ID.",
    );
  }
  return error;
}

