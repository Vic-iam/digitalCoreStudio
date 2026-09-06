import { supabase } from "../lib/supabase";
import type { CurrencyCode } from "../lib/currency";
import type { Business } from "../types";

export type CreateBusinessData = {
  name: string;
  business_type: string;
  phone?: string;
  address?: string;
  primary_color?: string;
  currency_code?: CurrencyCode;
};

export async function getMyBusiness() {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("No hay un usuario autenticado");
  }

  const { data: ownedBusiness, error: ownedBusinessError } = await supabase
    .from("businesses")
    .select("*")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (ownedBusinessError) {
    throw ownedBusinessError;
  }

  if (ownedBusiness) {
    return ownedBusiness as Business;
  }

  const { data: membership, error: membershipError } = await supabase
    .from("business_members")
    .select("business_id")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (membershipError) {
    throw membershipError;
  }

  if (!membership?.business_id) {
    return null;
  }

  const { data, error } = await supabase
    .from("businesses")
    .select("*")
    .eq("id", membership.business_id)
    .limit(1)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data as Business | null;
}

export async function createBusiness(
  businessData: CreateBusinessData
) {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("No hay un usuario autenticado");
  }

  const { data, error } = await supabase
    .from("businesses")
    .insert({
      owner_id: user.id,
      name: businessData.name,
      business_type: businessData.business_type,
      phone: businessData.phone || null,
      address: businessData.address || null,
      primary_color: businessData.primary_color || "#19352d",
      currency_code: businessData.currency_code || "ARS",
    })
    .select()
    .single();

  if (error) {
    throw error;
  }

  return data as Business;
}

export async function updateBusinessCurrency(
  businessId: string,
  currencyCode: CurrencyCode,
) {
  const { data, error } = await supabase
    .from("businesses")
    .update({ currency_code: currencyCode })
    .eq("id", businessId)
    .select()
    .single();

  if (error) throw error;
  return data as Business;
}