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

const selectedBusinessKey = "agenda-selected-business";

export async function getMyBusinesses() {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("No hay un usuario autenticado");
  }

  const [{ data: ownedBusinesses, error: ownedError }, { data: memberships, error: membershipsError }] =
    await Promise.all([
      supabase.from("businesses").select("*").eq("owner_id", user.id),
      supabase.from("business_members").select("business_id").eq("user_id", user.id),
    ]);

  if (ownedError) throw ownedError;
  if (membershipsError) throw membershipsError;

  const owned = (ownedBusinesses ?? []) as Business[];
  const ownedIds = new Set(owned.map((business) => business.id));
  const memberIds = (memberships ?? [])
    .map((membership) => membership.business_id)
    .filter((businessId) => !ownedIds.has(businessId));

  if (memberIds.length === 0) return owned;

  const { data: memberBusinesses, error: memberBusinessesError } = await supabase
    .from("businesses")
    .select("*")
    .in("id", memberIds);

  if (memberBusinessesError) throw memberBusinessesError;
  return [...owned, ...((memberBusinesses ?? []) as Business[])];
}

export function getSelectedBusinessId() {
  return localStorage.getItem(selectedBusinessKey);
}

export function setSelectedBusinessId(businessId: string) {
  localStorage.setItem(selectedBusinessKey, businessId);
}

export async function getMyBusiness() {
  const businesses = await getMyBusinesses();
  if (businesses.length === 0) return null;

  const selectedId = getSelectedBusinessId();
  const selectedBusiness = businesses.find((business) => business.id === selectedId);
  const business = selectedBusiness ?? businesses[0];

  if (selectedId !== business.id) setSelectedBusinessId(business.id);
  return business;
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

export async function getPublicBusiness(businessId: string) {
  const { data, error } = await supabase
    .from("businesses")
    .select("id, name, business_type, phone, address, primary_color, currency_code")
    .eq("id", businessId)
    .single();

  if (error) throw error;
  return data as Pick<Business, "id" | "name" | "business_type" | "phone" | "address" | "primary_color" | "currency_code">;
}