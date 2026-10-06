import { supabase } from "../lib/supabase";
import type { Product } from "../types";

export async function getProducts(businessId: string) {
  const { data, error } = await supabase
    .from("products")
    .select("*")
    .eq("business_id", businessId)
    .order("name");
  if (error) throw error;
  return (data ?? []) as Product[];
}

export async function createProduct(product: Omit<Product, "id" | "created_at">) {
  const { data, error } = await supabase.from("products").insert(product).select().single();
  if (error) throw error;
  return data as Product;
}

export async function updateProduct(
  id: string,
  product: Omit<Product, "id" | "created_at">,
) {
  const { data, error } = await supabase
    .from("products")
    .update(product)
    .eq("id", id)
    .eq("business_id", product.business_id)
    .select()
    .single();
  if (error) throw error;
  return data as Product;
}

export async function deleteProduct(id: string) {
  const { error } = await supabase.from("products").delete().eq("id", id);
  if (error) {
    if (error.code === "23503") {
      throw new Error("No se puede eliminar este producto porque está en uso.");
    }
    throw error;
  }
}

export async function updateProductStock(id: string, stock: number) {
  const { data, error } = await supabase.from("products").update({ stock }).eq("id", id).select().single();
  if (error) throw error;
  return data as Product;
}

export async function updateProductBySku(businessId: string, sku: string, product: Partial<Omit<Product, "id" | "business_id" | "created_at">>) {
  const { data, error } = await supabase.from("products").update(product).eq("business_id", businessId).eq("sku", sku).select().maybeSingle();
  if (error) throw error;
  return data as Product | null;
}