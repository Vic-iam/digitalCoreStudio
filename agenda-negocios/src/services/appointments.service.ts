import { supabase } from "../lib/supabase";
import type { Appointment } from "../types";

export async function getAppointments(businessId: string, from: string, to: string) {
	const { data, error } = await supabase
		.from("appointments")
		.select("*, client:clients(name, phone), service:services(name, duration_minutes, price)")
		.eq("business_id", businessId)
		.gte("starts_at", from)
		.lt("starts_at", to)
		.order("starts_at");

	if (error) throw error;
	return (data ?? []) as Appointment[];
}

export async function updateAppointmentStatus(id: string, status: Appointment["status"]) {
	const { data, error } = await supabase
		.from("appointments")
		.update({ status })
		.eq("id", id)
		.select()
		.single();

	if (error) throw error;
	return data as Appointment;
}

export async function updateAppointment(input: {
	id: string;
	client_id: string;
	service_id: string;
	professional_id: string | null;
	starts_at: string;
	ends_at: string;
	price: number;
	notes?: string | null;
}) {
	const { data, error } = await supabase
		.from("appointments")
		.update({
			client_id: input.client_id,
			service_id: input.service_id,
			professional_id: input.professional_id,
			starts_at: input.starts_at,
			ends_at: input.ends_at,
			price: input.price,
			notes: input.notes ?? null,
		})
		.eq("id", input.id)
		.select("*, client:clients(name, phone), service:services(name, duration_minutes, price)")
		.single();

	if (error) throw error;
	return data as Appointment;
}

export async function deleteAppointment(id: string) {
	const { error } = await supabase.from("appointments").delete().eq("id", id);

	if (error) throw error;
}

export async function createAppointment(input: {
	business_id: string;
	client_id: string;
	service_id: string;
	professional_id: string | null;
	starts_at: string;
	ends_at: string;
	price: number;
	notes?: string | null;
}) {
	const { data, error } = await supabase
		.from("appointments")
		.insert({ ...input, status: "pending" })
		.select("*, client:clients(name, phone), service:services(name, duration_minutes, price)")
		.single();

	if (error) throw error;
	return data as Appointment;
}
