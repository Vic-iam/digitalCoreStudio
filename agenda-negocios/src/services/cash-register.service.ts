import { supabase } from "../lib/supabase";
import type { CashRegisterEntry, CashRegisterItemType, PaymentMethod, Product } from "../types";

export async function getCashRegisterEntries(businessId: string, date: string) {
  const { data, error } = await supabase
    .from("cash_register_entries")
    .select("*")
    .eq("business_id", businessId)
    .eq("entry_date", date)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return (data ?? []) as CashRegisterEntry[];
}

export async function createCashRegisterEntry(input: {
  businessId: string;
  date: string;
  description: string;
  amount: number;
  paymentMethod: PaymentMethod;
  itemType?: CashRegisterItemType | null;
  clientName?: string | null;
  clientEmail?: string | null;
  notes?: string | null;
}) {
  const { data, error } = await supabase
    .from("cash_register_entries")
    .insert({
      business_id: input.businessId,
      entry_date: input.date,
      description: input.description,
      amount: input.amount,
      payment_method: input.paymentMethod,
      item_type: input.itemType ?? null,
      client_name: input.clientName ?? null,
      client_email: input.clientEmail ?? null,
      notes: input.notes ?? null,
    })
    .select()
    .single();

  if (error) throw error;
  return data as CashRegisterEntry;
}

export async function registerCashSale(input: {
  businessId: string;
  date: string;
  description: string;
  amount: number;
  paymentMethod: PaymentMethod;
  itemType: CashRegisterItemType;
  clientName: string | null;
  clientEmail: string | null;
  notes: string | null;
  productItems: Array<{
    productId: string;
    quantity: number;
    unitPrice: number;
  }>;
}) {
  const { data, error } = await supabase.rpc("register_cash_sale", {
    p_business_id: input.businessId,
    p_entry_date: input.date,
    p_description: input.description,
    p_amount: input.amount,
    p_payment_method: input.paymentMethod,
    p_item_type: input.itemType,
    p_client_name: input.clientName,
    p_client_email: input.clientEmail,
    p_notes: input.notes,
    p_product_items: input.productItems,
  });

  if (error) throw error;
  return data as { entry: CashRegisterEntry; products: Product[] };
}

export async function updateCashRegisterEntry(input: {
  id: string;
  description: string;
  amount: number;
  paymentMethod: PaymentMethod;
  itemType: CashRegisterItemType | null;
}) {
  const { data, error } = await supabase
    .from("cash_register_entries")
    .update({
      description: input.description,
      amount: input.amount,
      payment_method: input.paymentMethod,
      item_type: input.itemType,
    })
    .eq("id", input.id)
    .select()
    .single();

  if (error) throw error;
  return data as CashRegisterEntry;
}

export async function deleteCashRegisterEntry(id: string) {
  const { data, error } = await supabase.rpc("delete_cash_register_entry", {
    p_entry_id: id,
  });

  if (error) throw error;
  return data as Product[];
}

export async function getCashRegisterEntriesBetween(
  businessId: string,
  from: string,
  to: string,
) {
  const { data, error } = await supabase
    .from("cash_register_entries")
    .select("*")
    .eq("business_id", businessId)
    .gte("entry_date", from)
    .lte("entry_date", to)
    .order("entry_date")
    .order("created_at");

  if (error) throw error;
  return (data ?? []) as CashRegisterEntry[];
}