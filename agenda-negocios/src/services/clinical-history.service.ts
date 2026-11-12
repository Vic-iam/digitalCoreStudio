import { supabase } from "../lib/supabase";
import type { ClinicalPatient, ClinicalRecord } from "../types";

export async function getClinicalPatients(businessId: string) {
	const { data, error } = await supabase
		.from("clinical_patients")
		.select("*")
		.eq("business_id", businessId)
		.order("name");

	if (error) throw error;
	return (data ?? []) as ClinicalPatient[];
}

export async function createClinicalPatient(input: {
	business_id: string;
	client_id: string;
	name: string;
	species?: string | null;
	breed?: string | null;
	sex?: string | null;
	birth_date?: string | null;
	allergies?: string | null;
}) {
	const { data, error } = await supabase
		.from("clinical_patients")
		.insert({
			...input,
			name: input.name.trim(),
			species: input.species?.trim() || null,
			breed: input.breed?.trim() || null,
			sex: input.sex || null,
			birth_date: input.birth_date || null,
			allergies: input.allergies?.trim() || null,
		})
		.select()
		.single();

	if (error) throw error;
	return data as ClinicalPatient;
}

export async function getClinicalRecords(businessId: string, patientId: string) {
	const { data, error } = await supabase
		.from("clinical_records")
		.select("*")
		.eq("business_id", businessId)
		.eq("patient_id", patientId)
		.order("visited_at", { ascending: false });

	if (error) throw error;
	return (data ?? []) as ClinicalRecord[];
}

export async function createClinicalRecord(input: {
	business_id: string;
	patient_id: string;
	visited_at: string;
	reason: string;
	diagnosis?: string | null;
	treatment?: string | null;
	medication?: string | null;
	notes?: string | null;
}) {
	const { data, error } = await supabase
		.from("clinical_records")
		.insert({
			...input,
			reason: input.reason.trim(),
			diagnosis: input.diagnosis?.trim() || null,
			treatment: input.treatment?.trim() || null,
			medication: input.medication?.trim() || null,
			notes: input.notes?.trim() || null,
		})
		.select()
		.single();

	if (error) throw error;
	return data as ClinicalRecord;
}