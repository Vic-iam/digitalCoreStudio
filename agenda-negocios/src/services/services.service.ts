import { supabase } from "../lib/supabase";
import type { Service } from "../types";

export async function getServices(businessId: string) {
  const { data, error } = await supabase
    .from("services")
    .select("*")
    .eq("business_id", businessId)
    .order("name");

  if (error) {
    throw error;
  }

  return (data ?? []) as Service[];
}

export async function createService(service: {
  business_id: string;
  name: string;
  description?: string | null;
  kind?: "service" | "product";
  duration_minutes: number;
  price: number;
  active?: boolean;
}) {
  const { data, error } = await supabase
    .from("services")
    .insert({
      ...service,
      kind: service.kind ?? "service",
      active: service.active ?? true,
    })
    .select()
    .single();

  if (error) {
    throw error;
  }

  return data as Service;
}

export async function createMultipleServices(services: Array<{
  business_id: string;
  name: string;
  description?: string | null;
  kind?: "service" | "product";
  duration_minutes: number;
  price: number;
  active?: boolean;
}>) {
  const payload = services.map((s) => ({
    ...s,
    kind: s.kind ?? "service",
    active: s.active ?? true,
  }));
  const { data, error } = await supabase
    .from("services")
    .insert(payload)
    .select();

  if (error) {
    throw error;
  }

  return (data ?? []) as Service[];
}

export async function deleteService(id: string) {
  const { error } = await supabase.from("services").delete().eq("id", id);

  if (error) {
    if (error.code === "23503") {
      throw new Error("No se puede eliminar un servicio con turnos registrados.");
    }
    throw error;
  }
}

export async function updateService(input: {
  id: string;
  name: string;
  description?: string | null;
  kind: "service" | "product";
  duration_minutes: number;
  price: number;
  active?: boolean;
}) {
  const { data, error } = await supabase
    .from("services")
    .update({
      name: input.name,
      description: input.description ?? null,
      kind: input.kind,
      duration_minutes: input.duration_minutes,
      price: input.price,
      active: input.active ?? true,
    })
    .eq("id", input.id)
    .select()
    .single();

  if (error) throw error;
  return data as Service;
}

export async function getPublicServices(businessId: string) {
  const { data, error } = await supabase
    .from("services")
    .select("id, business_id, name, description, kind, duration_minutes, price, active, created_at")
    .eq("business_id", businessId)
    .eq("kind", "service")
    .eq("active", true)
    .order("name");

  if (error) throw error;
  return (data ?? []) as Service[];
}