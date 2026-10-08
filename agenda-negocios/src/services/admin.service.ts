import { supabase } from "../lib/supabase";
import { clearBusinessesCache } from "./businesses.service";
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
  clearBusinessesCache();
  return data as {
    user: { id: string; email: string };
    business: { id: string; name: string; public_slug?: string | null };
  };
}

export async function getAdminBusinesses() {
  try {
    const { data, error } = await supabase.functions.invoke("manage-businesses", {
      body: { action: "list" },
    });
    if (!error && data?.businesses) {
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
  } catch {
    // Edge Function not available or failed
  }

  const { data, error } = await supabase
    .from("businesses")
    .select("*")
    .order("name");

  if (error) throw error;
  return (data ?? []).map((b) => ({
    ...b,
    owner_email: "",
  })) as Array<{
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
  try {
    const { data, error } = await supabase.functions.invoke("manage-businesses", {
      body: { ...input },
    });
    if (!error && data?.business) {
      clearBusinessesCache();
      return data.business;
    }
  } catch {
    // Edge Function not available or failed
  }

  const { data, error } = await supabase
    .from("businesses")
    .update({
      name: input.name,
      business_type: input.businessType,
      phone: input.phone.trim() || null,
      address: input.address.trim() || null,
      logo_url: input.logoUrl?.trim() || null,
      currency_code: input.currencyCode,
      primary_color: input.primaryColor,
      secondary_color: input.secondaryColor,
      background_color: input.backgroundColor,
      text_color: input.textColor,
      title_color: input.titleColor,
    })
    .eq("id", input.id)
    .select()
    .single();

  if (error) throw error;
  clearBusinessesCache();
  return data;
}

