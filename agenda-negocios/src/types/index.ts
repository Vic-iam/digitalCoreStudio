import type { CurrencyCode } from "../lib/currency";

export type Business = {
	id: string;
	owner_id: string;
	name: string;
	public_slug: string | null;
	business_type: string;
	phone: string | null;
	address: string | null;
	logo_url: string | null;
	primary_color: string;
	secondary_color?: string;
	background_color?: string;
	text_color?: string;
	title_color?: string;
	currency_code: CurrencyCode;
	working_hours: Record<string, { enabled: boolean; open: string; close: string }>;
	created_at: string;
};

export type Client = {
	id: string;
	business_id: string;
	name: string;
	phone: string | null;
	email: string | null;
	notes: string | null;
	is_frequent: boolean;
	created_at: string;
};

export type ClinicalPatient = {
	id: string;
	business_id: string;
	client_id: string;
	name: string;
	species: string | null;
	breed: string | null;
	sex: string | null;
	birth_date: string | null;
	allergies: string | null;
	created_at: string;
};

export type ClinicalRecord = {
	id: string;
	business_id: string;
	patient_id: string;
	visited_at: string;
	reason: string;
	diagnosis: string | null;
	treatment: string | null;
	medication: string | null;
	notes: string | null;
	created_at: string;
};

export type Service = {
	id: string;
	business_id: string;
	name: string;
	description: string | null;
	kind: "service" | "product";
	duration_minutes: number;
	price: number;
	active: boolean;
	created_at: string;
};

export type Product = {
	id: string;
	business_id: string;
	name: string;
	sku: string | null;
	category: string | null;
	stock: number;
	minimum_stock: number;
	unit: string;
	cost_price: number;
	sale_price: number;
	description: string | null;
	created_at: string;
};

export type Appointment = {
	id: string;
	business_id: string;
	client_id: string;
	service_id: string;
	professional_id: string | null;
	employee_id: string | null;
	starts_at: string;
	ends_at: string;
	status: "pending" | "confirmed" | "completed" | "cancelled";
	price: number;
	notes: string | null;
	created_at: string;
	notification_dismissed_at?: string | null;
	client?: Pick<Client, "name" | "phone" | "email">;
	service?: Pick<Service, "name" | "description" | "duration_minutes" | "price">;
};

export type AvailabilityBlock = {
	id: string;
	business_id: string;
	starts_at: string;
	ends_at: string;
	label: string | null;
	created_at: string;
};

export type ProfessionalPosition =
	| "owner"
	| "manager"
	| "professional"
	| "assistant"
	| "receptionist";

export type Professional = {
	id: string;
	business_id: string;
	name: string;
	email: string | null;
	phone: string | null;
	position: ProfessionalPosition;
	active: boolean;
	created_at: string;
};

export type PaymentMethod = "cash" | "transfer" | "card";
export type CashRegisterItemType = "service" | "product" | "mixed";

export type CashRegisterPaymentSplit = {
	cash_register_entry_id: string;
	payment_method: PaymentMethod;
	amount: number;
};

export type CashRegisterEntry = {
	id: string;
	business_id: string;
	entry_date: string;
	description: string;
	amount: number;
	payment_method: PaymentMethod;
	item_type?: CashRegisterItemType | null;
	client_name: string | null;
	client_email: string | null;
	notes: string | null;
	created_at: string;
	payment_splits?: CashRegisterPaymentSplit[];
};
