import { supabase } from "../lib/supabase";
import type { Client } from "../types";

function getClientErrorMessage(error: { code?: string; message?: string } | null) {
	const message = error?.message?.toLowerCase() ?? "";

	if (!error) return "No se pudo guardar el cliente";

	if (error.code === "42P01" || message.includes("does not exist")) {
		return "La tabla de clientes no existe en Supabase. Ejecutá la migración de clientes.";
	}

	if (error.code === "42501" || message.includes("row level security")) {
		return "No tenés permisos para guardar clientes en este negocio.";
	}

	if (error.code === "23505") {
		return "Ya existe un cliente con ese nombre en este negocio.";
	}

	return error.message || "No se pudo guardar el cliente";
}

export async function getClients(businessId: string) {
	const { data, error } = await supabase
		.from("clients")
		.select("*")
		.eq("business_id", businessId)
		.order("name");

	if (error) {
		throw new Error(getClientErrorMessage(error));
	}
	return (data ?? []) as Client[];
}

export async function createClient(
	client: Omit<Client, "id" | "created_at" | "is_frequent">,
) {
	const normalizedName = client.name.trim().toLocaleLowerCase();
	const { data: existingClients, error: existingClientsError } = await supabase
		.from("clients")
		.select("name")
		.eq("business_id", client.business_id);

	if (existingClientsError) {
		throw new Error(getClientErrorMessage(existingClientsError));
	}

	const duplicate = existingClients?.some(
		(existingClient) => existingClient.name.trim().toLocaleLowerCase() === normalizedName,
	);
	if (duplicate) {
		throw new Error("Ya existe un cliente con ese nombre en este negocio.");
	}

	const { data, error } = await supabase
		.from("clients")
		.insert({ ...client, name: client.name.trim(), is_frequent: false })
		.select()
		.single();

	if (error) {
		throw new Error(getClientErrorMessage(error));
	}
	return data as Client;
}

export async function updateClientFrequency(clientId: string, isFrequent: boolean) {
	const { data, error } = await supabase
		.from("clients")
		.update({ is_frequent: isFrequent })
		.eq("id", clientId)
		.select()
		.single();

	if (error) throw new Error(getClientErrorMessage(error));
	return data as Client;
}

export async function deleteClient(clientId: string) {
	const { error } = await supabase
		.from("clients")
		.delete()
		.eq("id", clientId);

	if (error) {
		if (error.code === "23503") {
			throw new Error("No se puede eliminar un cliente con turnos registrados.");
		}
		throw new Error(getClientErrorMessage(error));
	}
}
