import { supabase } from "../lib/supabase";
import type { Business } from "../types";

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

export async function getPublicBusiness(businessSlug: string) {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(businessSlug);
  const { data, error } = await supabase
    .from("businesses")
    .select("id, name, public_slug, business_type, phone, address, logo_url, primary_color, secondary_color, background_color, text_color, title_color, currency_code, working_hours")
    .eq(isUuid ? "id" : "public_slug", businessSlug)
    .single();

  if (error) throw error;
  return data as Pick<Business, "id" | "name" | "public_slug" | "business_type" | "phone" | "address" | "logo_url" | "primary_color" | "secondary_color" | "background_color" | "text_color" | "title_color" | "currency_code" | "working_hours">;
}