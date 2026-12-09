import { supabase } from "../lib/supabase";
import type { Appointment, AvailabilityBlock } from "../types";


export async function getAppointments(businessId: string, from?: string, to?: string) {
	let query = supabase
		.from("appointments")
		.select("*, client:clients(name, phone, email), service:services(name, description, duration_minutes, price)")
		.eq("business_id", businessId)
		.order("starts_at", { ascending: false });

	if (from && to) {
		query = query.gte("starts_at", from).lt("starts_at", to);
	}

	const { data, error } = await query;

	if (error) throw error;
	return (data ?? []) as Appointment[];
}

export async function getAvailabilityBlocks(businessId: string, from?: string, to?: string) {
	let query = supabase.from("availability_blocks").select("*").eq("business_id", businessId).order("starts_at");
	if (from && to) query = query.gte("starts_at", from).lt("starts_at", to);
	const { data, error } = await query;
	if (error) throw error;
	return (data ?? []) as AvailabilityBlock[];
}

export async function createAvailabilityBlock(input: { business_id: string; starts_at: string; ends_at: string; label?: string | null }) {
	const { data, error } = await supabase.from("availability_blocks").insert({ ...input, label: input.label?.trim() || "Pausa" }).select().single();
	if (error) throw error;
	return data as AvailabilityBlock;
}

export async function deleteAvailabilityBlock(id: string) {
	const { error } = await supabase.from("availability_blocks").delete().eq("id", id);
	if (error) throw error;
}

export async function getPublicBusyRanges(businessId: string, from: string, to: string, professionalId?: string | null) {
	const { data, error } = await supabase.rpc("get_public_busy_ranges", {
		p_business_id: businessId,
		p_from: from,
		p_to: to,
		p_professional_id: professionalId ?? null,
	});
	if (error) throw error;
	return (data ?? []) as Array<{ starts_at: string; ends_at: string; kind: "appointment" | "break" }>;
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

export async function dismissAppointmentNotifications(ids: string[]) {
	if (ids.length === 0) return;

	const { data, error } = await supabase
		.from("appointments")
		.update({ notification_dismissed_at: new Date().toISOString() })
		.in("id", ids)
		.select("id");

	if (
		error &&
		(error.code === "42703" || error.code === "PGRST204") &&
		error.message.includes("notification_dismissed_at")
	) {
		throw new Error(
			"Falta ejecutar supabase/appointment-notification-dismissal.sql en Supabase.",
		);
	}
	if (error) throw error;

	if ((data?.length ?? 0) < ids.length) {
		throw new Error("No se pudieron quitar todas las notificaciones. Actualizá la página e intentá nuevamente.");
	}
}

export async function dismissAppointmentNotification(id: string) {
	await dismissAppointmentNotifications([id]);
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
		.select("*, client:clients(name, phone, email), service:services(name, description, duration_minutes, price)")
		.single();

	if (error?.code === "23P01") {
		throw new Error("El cliente o el profesional ya tiene un turno que se superpone con ese horario.");
	}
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
		.select("*, client:clients(name, phone, email), service:services(name, description, duration_minutes, price)")
		.single();

	if (error) {
		if (error.code === "42703" && error.message.includes("professional_id")) {
			throw new Error(
				"La base de datos todavía no tiene la columna professional_id. Ejecutá supabase/appointment-professional.sql en el SQL Editor de Supabase.",
			);
		}
		if (error.code === "23P01") {
			throw new Error("El cliente o el profesional ya tiene un turno que se superpone con ese horario.");
		}
		throw error;
	}
	return data as Appointment;
}

export async function requestPublicAppointment(input: {
	business_id: string;
	client_name: string;
	client_phone: string;
	client_email?: string | null;
	service_id: string;
	professional_id?: string | null;
	starts_at: string;
	ends_at: string;
	price: number;
	notes?: string | null;
}) {
	const { data, error } = await supabase.rpc("request_public_appointment", {
		p_business_id: input.business_id,
		p_client_name: input.client_name.trim(),
		p_client_phone: input.client_phone.trim(),
		p_client_email: input.client_email?.trim() || null,
		p_service_id: input.service_id,
		p_professional_id: input.professional_id || null,
		p_starts_at: input.starts_at,
		p_ends_at: input.ends_at,
		p_price: input.price,
		p_notes: input.notes?.trim() || null,
	});

	if (error) {
		if (error.code === "23P01") {
			throw new Error("Ese horario ya no está disponible. Elegí otro momento.");
		}
		throw error;
	}

	return data as string;
}
