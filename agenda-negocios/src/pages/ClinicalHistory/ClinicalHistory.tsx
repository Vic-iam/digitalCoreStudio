import { useEffect, useState, type FormEvent } from "react";
import {
	AlertTriangle,
	CalendarDays,
	ChevronRight,
	ClipboardPlus,
	Mail,
	PawPrint,
	Phone,
	Plus,
	Search,
	Stethoscope,
	UserRound,
	UsersRound,
	X,
} from "lucide-react";
import { getMyBusiness } from "../../services/businesses.service";
import { createClient, getClients } from "../../services/clients.service";
import {
	createClinicalPatient,
	createClinicalRecord,
	getClinicalPatients,
	getClinicalRecords,
} from "../../services/clinical-history.service";
import type { Business, Client, ClinicalPatient, ClinicalRecord } from "../../types";
import Loading from "../../components/Loading/Loading";
import styles from "./Style/ClinicalHistory.module.css";

function localDateTimeValue(date = new Date()) {
	const offset = date.getTimezoneOffset() * 60_000;
	return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function formatDate(value: string) {
	return new Date(value).toLocaleString("es-AR", {
		dateStyle: "medium",
		timeStyle: "short",
	});
}

export default function ClinicalHistory() {
	const [business, setBusiness] = useState<Business | null>(null);
	const [clients, setClients] = useState<Client[]>([]);
	const [patients, setPatients] = useState<ClinicalPatient[]>([]);
	const [selectedPatientId, setSelectedPatientId] = useState("");
	const [patientSearch, setPatientSearch] = useState("");
	const [records, setRecords] = useState<ClinicalRecord[]>([]);
	const [showPatientForm, setShowPatientForm] = useState(false);
	const [isCreatingClient, setIsCreatingClient] = useState(false);
	const [clientId, setClientId] = useState("");
	const [newClientName, setNewClientName] = useState("");
	const [newClientPhone, setNewClientPhone] = useState("");
	const [newClientEmail, setNewClientEmail] = useState("");
	const [newClientNotes, setNewClientNotes] = useState("");
	const [patientName, setPatientName] = useState("");
	const [species, setSpecies] = useState("");
	const [breed, setBreed] = useState("");
	const [sex, setSex] = useState("");
	const [birthDate, setBirthDate] = useState("");
	const [allergies, setAllergies] = useState("");
	const [visitedAt, setVisitedAt] = useState(localDateTimeValue);
	const [reason, setReason] = useState("");
	const [diagnosis, setDiagnosis] = useState("");
	const [treatment, setTreatment] = useState("");
	const [medication, setMedication] = useState("");
	const [recordNotes, setRecordNotes] = useState("");
	const [error, setError] = useState("");
	const [success, setSuccess] = useState("");
	const [isLoading, setIsLoading] = useState(true);
	const [isSaving, setIsSaving] = useState(false);

	const isVeterinary = business?.business_type.trim().toLocaleLowerCase() === "veterinaria";
	const patientLabel = isVeterinary ? "mascota" : "paciente";
	const selectedPatient = patients.find((patient) => patient.id === selectedPatientId);
	const selectedOwner = clients.find((client) => client.id === selectedPatient?.client_id);
	const filteredPatients = patients.filter((patient) => {
		const ownerName = clients.find((client) => client.id === patient.client_id)?.name ?? "";
		const query = patientSearch.trim().toLocaleLowerCase();
		return !query || [patient.name, patient.species, patient.breed, ownerName]
			.some((value) => value?.toLocaleLowerCase().includes(query));
	});

	useEffect(() => {
		void (async () => {
			try {
				const activeBusiness = await getMyBusiness();
				if (!activeBusiness) throw new Error("No se encontró un negocio activo.");
				if (!["veterinaria", "consultorio"].includes(activeBusiness.business_type.trim().toLocaleLowerCase())) {
					throw new Error("El historial clínico está disponible para veterinarias y consultorios.");
				}
				const [businessClients, businessPatients] = await Promise.all([
					getClients(activeBusiness.id),
					getClinicalPatients(activeBusiness.id),
				]);
				setBusiness(activeBusiness);
				setClients(businessClients);
				setPatients(businessPatients);
			} catch (loadError) {
				setError(loadError instanceof Error ? loadError.message : "No se pudo cargar el historial clínico.");
			} finally {
				setIsLoading(false);
			}
		})();
	}, []);

	useEffect(() => {
		if (!business || !selectedPatientId) return;
		let isCurrentRequest = true;
		void getClinicalRecords(business.id, selectedPatientId)
			.then((loadedRecords) => {
				if (isCurrentRequest) setRecords(loadedRecords);
			})
			.catch((loadError: unknown) => {
				if (isCurrentRequest) {
					setError(loadError instanceof Error ? loadError.message : "No se pudo cargar el historial.");
				}
			});
		return () => {
			isCurrentRequest = false;
		};
	}, [business, selectedPatientId]);

	async function handleCreateClient() {
		if (!business) return;
		const name = newClientName.trim();
		const phone = newClientPhone.trim();
		const email = newClientEmail.trim().toLowerCase();
		const normalizedPhone = phone.replace(/\D/g, "");

		setError("");
		setSuccess("");
		if (name.length < 2) {
			setError("Ingresá un nombre válido de al menos 2 caracteres.");
			return;
		}
		if (!phone && !email) {
			setError("Agregá al menos un teléfono o un email para guardar el cliente.");
			return;
		}
		if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
			setError("Ingresá un email válido.");
			return;
		}
		if (phone && !/^[\d\s()+-]{7,20}$/.test(phone)) {
			setError("Ingresá un teléfono válido.");
			return;
		}
		if (clients.some((client) =>
			(email && client.email?.toLowerCase() === email) ||
			(normalizedPhone && client.phone?.replace(/\D/g, "") === normalizedPhone),
		)) {
			setError("Ya existe un cliente con ese email o teléfono.");
			return;
		}

		setIsSaving(true);
		try {
			const client = await createClient({
				business_id: business.id,
				name,
				phone: phone || null,
				email: email || null,
				notes: newClientNotes.trim() || null,
			});
			setClients((current) =>
				[...current, client].sort((a, b) => a.name.localeCompare(b.name)),
			);
			setClientId(client.id);
			setNewClientName("");
			setNewClientPhone("");
			setNewClientEmail("");
			setNewClientNotes("");
			setIsCreatingClient(false);
			setSuccess(`Cliente guardado: ${client.name}. Ahora completá la ficha clínica.`);
		} catch (saveError) {
			setError(saveError instanceof Error ? saveError.message : "No se pudo guardar el cliente.");
		} finally {
			setIsSaving(false);
		}
	}

	async function handleCreatePatient(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!business) return;
		setError("");
		setSuccess("");
		setIsSaving(true);
		try {
			const patient = await createClinicalPatient({
				business_id: business.id,
				client_id: clientId,
				name: patientName,
				species: isVeterinary ? species : null,
				breed: isVeterinary ? breed : null,
				sex: isVeterinary ? sex : null,
				birth_date: isVeterinary ? birthDate : null,
				allergies,
			});
			setPatients((current) => [...current, patient].sort((a, b) => a.name.localeCompare(b.name)));
			setRecords([]);
			setSelectedPatientId(patient.id);
			setShowPatientForm(false);
			setClientId("");
			setPatientName("");
			setSpecies("");
			setBreed("");
			setSex("");
			setBirthDate("");
			setAllergies("");
			setSuccess(`${isVeterinary ? "Mascota" : "Paciente"} registrado: ${patient.name}`);
		} catch (saveError) {
			setError(saveError instanceof Error ? saveError.message : "No se pudo guardar el paciente.");
		} finally {
			setIsSaving(false);
		}
	}

	async function handleCreateRecord(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!business || !selectedPatient) return;
		setError("");
		setSuccess("");
		setIsSaving(true);
		try {
			const record = await createClinicalRecord({
				business_id: business.id,
				patient_id: selectedPatient.id,
				visited_at: new Date(visitedAt).toISOString(),
				reason,
				diagnosis,
				treatment,
				medication,
				notes: recordNotes,
			});
			setRecords((current) => [record, ...current].sort((a, b) => b.visited_at.localeCompare(a.visited_at)));
			setVisitedAt(localDateTimeValue());
			setReason("");
			setDiagnosis("");
			setTreatment("");
			setMedication("");
			setRecordNotes("");
			setSuccess("Consulta agregada al historial clínico.");
		} catch (saveError) {
			setError(saveError instanceof Error ? saveError.message : "No se pudo guardar la consulta.");
		} finally {
			setIsSaving(false);
		}
	}

	return (
		<section className={styles.page}>
			<header className={`page-header ${styles.pageHeader}`}>
				<div>
					<p className={`eyebrow ${styles.pageEyebrow}`}><Stethoscope size={15} /> Atención y seguimiento</p>
					<h1>Historial clínico</h1>
					<p>Pacientes, consultas y tratamientos de {business?.name ?? "tu negocio"}.</p>
				</div>
				<button className={`button-primary ${styles.addPatientButton}`} type="button" onClick={() => setShowPatientForm((visible) => !visible)}>
					{showPatientForm ? <><X size={17} /> Cerrar</> : <><Plus size={18} /> Nuevo {patientLabel}</>}
				</button>
			</header>

			{error && <p className={`error-message ${styles.feedbackMessage}`} role="alert">{error}</p>}
			{success && <p className={`success-message ${styles.feedbackMessage}`} role="status">{success}</p>}

			{showPatientForm && (
				<form className={`panel form-grid ${styles.formPanel}`} onSubmit={(event) => void handleCreatePatient(event)}>
					<div className={styles.formIntro}>
						<div className={styles.formTitle}>
							<span className={styles.sectionIcon}><PawPrint size={19} /></span>
							<div><p className="eyebrow">Ficha clínica</p><h2>Registrar {patientLabel}</h2></div>
						</div>
						<span className={styles.formHint}>Datos del paciente y su responsable</span>
					</div>
					<div className={`field field-wide ${styles.clientSection}`}>
						{isCreatingClient ? <>
							<div className={styles.clientSectionHeader}>
								<strong>Nuevo cliente responsable</strong>
								{clients.length > 0 && <button className="button-secondary" type="button" onClick={() => setIsCreatingClient(false)}>Elegir cliente existente</button>}
							</div>
							<div className={styles.newClientFields}>
								<label className="field">Nombre del cliente
									<input value={newClientName} onChange={(event) => setNewClientName(event.target.value)} maxLength={120} required />
								</label>
								<label className="field">Teléfono
									<input type="tel" value={newClientPhone} onChange={(event) => setNewClientPhone(event.target.value)} maxLength={30} placeholder="Ingresá un teléfono" />
								</label>
								<label className="field">Email
									<input type="email" value={newClientEmail} onChange={(event) => setNewClientEmail(event.target.value)} maxLength={160} placeholder="Ingresá un email" />
								</label>
								<label className="field">Notas del cliente
									<input value={newClientNotes} onChange={(event) => setNewClientNotes(event.target.value)} maxLength={500} />
								</label>
							</div>
							<div className={styles.formActions}>
								<button className="button-primary" type="button" onClick={() => void handleCreateClient()} disabled={isSaving}>
									{isSaving ? <Loading label="Guardando cliente..." inline size="sm" /> : "Guardar cliente"}
								</button>
								<span className={styles.formHint}>Se guardará en Clientes y quedará seleccionado para esta ficha.</span>
							</div>
						</> : <>
							<label className="field">Responsable
								<select value={clientId} onChange={(event) => setClientId(event.target.value)} required>
									<option value="">Seleccioná un cliente</option>
									{clients.map((client) => <option value={client.id} key={client.id}>{client.name}</option>)}
								</select>
							</label>
							<button className="button-secondary" type="button" onClick={() => { setClientId(""); setIsCreatingClient(true); }}>
								+ Nuevo cliente
							</button>
							{clients.length === 0 && <span className={styles.formHint}>No hay clientes registrados todavía. Creá uno para continuar.</span>}
						</>}
					</div>
					<label className="field">Nombre del {patientLabel}
						<input value={patientName} onChange={(event) => setPatientName(event.target.value)} maxLength={100} required />
					</label>
					{isVeterinary && <>
						<label className="field">Especie<input value={species} onChange={(event) => setSpecies(event.target.value)} maxLength={60} placeholder="Perro, gato..." required /></label>
						<label className="field">Raza<input value={breed} onChange={(event) => setBreed(event.target.value)} maxLength={80} /></label>
						<label className="field">Sexo
							<select value={sex} onChange={(event) => setSex(event.target.value)}><option value="">Sin especificar</option><option value="Macho">Macho</option><option value="Hembra">Hembra</option></select>
						</label>
						<label className="field">Fecha de nacimiento<input type="date" value={birthDate} onChange={(event) => setBirthDate(event.target.value)} /></label>
					</>}
					<label className="field field-wide">Alergias y alertas
						<textarea rows={2} value={allergies} onChange={(event) => setAllergies(event.target.value)} maxLength={500} placeholder="Alergias conocidas, condiciones importantes..." />
					</label>
					<div className={`form-actions ${styles.formActions}`}>
						<button className="button-primary" type="submit" disabled={isSaving || !clientId || isCreatingClient}>
							{isSaving ? <Loading label="Guardando..." inline size="sm" /> : `Guardar ${patientLabel}`}
						</button>
						{isCreatingClient && <span className={styles.formHint}>Guardá el cliente antes de continuar con la ficha clínica.</span>}
					</div>
				</form>
			)}

			<div className={styles.workspace}>
				<section className={`panel ${styles.patientPanel}`} aria-label="Listado de pacientes">
			<div className={styles.panelHeading}>
				<div>
					<p className="eyebrow">Directorio</p>
					<h2>Pacientes</h2>
				</div>
				<span className={styles.countBadge}>{patients.length}</span>
			</div>
			{patients.length > 0 && (
				<label className={styles.searchBox}>
					<Search size={17} aria-hidden="true" />
					<input
						type="search"
						value={patientSearch}
						onChange={(event) => setPatientSearch(event.target.value)}
						placeholder="Buscar paciente o responsable"
						aria-label="Buscar pacientes"
					/>
				</label>
			)}
			{isLoading ? <div className={styles.loadingState}><Loading label="Cargando pacientes..." /></div> : patients.length === 0 ? (
				<div className={styles.emptyState}>
					<UsersRound size={28} aria-hidden="true" />
					<strong>Aún no hay pacientes</strong>
					<p>Registrá el primero para comenzar su seguimiento.</p>
					<button className="button-secondary" type="button" onClick={() => setShowPatientForm(true)}>
						<Plus size={16} /> Registrar {patientLabel}
					</button>
				</div>
			) : filteredPatients.length === 0 ? (
				<div className={styles.searchEmpty}><Search size={20} /><span>No hay pacientes que coincidan.</span></div>
			) : (
				<div className={styles.patientList}>
					{filteredPatients.map((patient) => {
						const owner = clients.find((client) => client.id === patient.client_id);
						return (
							<button
								className={`${styles.patientRow} ${selectedPatientId === patient.id ? styles.patientRowActive : ""}`}
								type="button"
								key={patient.id}
								onClick={() => {
									if (selectedPatientId !== patient.id) {
										setRecords([]);
										setSelectedPatientId(patient.id);
									}
								}}
								aria-current={selectedPatientId === patient.id ? "true" : undefined}
							>
								<span className={styles.patientAvatar} aria-hidden="true">{patient.name.charAt(0).toLocaleUpperCase()}</span>
								<span className={styles.patientSummary}>
									<strong>{patient.name}</strong>
									<small>{isVeterinary ? [patient.species, patient.breed].filter(Boolean).join(" · ") || "Sin especie indicada" : "Ficha clínica"}</small>
									<span className={styles.ownerName}><UserRound size={12} /> {owner?.name ?? "Responsable no disponible"}</span>
								</span>
								<ChevronRight className={styles.patientArrow} size={16} aria-hidden="true" />
							</button>
						);
					})}
				</div>
			)}
				</section>

				<section className={`panel ${styles.historyPanel}`} aria-label="Detalle de historia clínica">
					{selectedPatient ? <>
						<div className={styles.patientHeader}>
					<div className={styles.patientIdentity}>
						<span className={styles.patientAvatarLarge} aria-hidden="true">{selectedPatient.name.charAt(0).toLocaleUpperCase()}</span>
						<div>
							<p className="eyebrow">Ficha de {patientLabel}</p>
							<h2>{selectedPatient.name}</h2>
							<p className={styles.ownerContact}><UserRound size={14} /> {selectedOwner?.name ?? "Responsable no disponible"}</p>
						</div>
					</div>
					{isVeterinary && <div className={styles.patientFacts}>
						{selectedPatient.species && <span><small>Especie</small>{selectedPatient.species}</span>}
						{selectedPatient.breed && <span><small>Raza</small>{selectedPatient.breed}</span>}
						{selectedPatient.sex && <span><small>Sexo</small>{selectedPatient.sex}</span>}
						{selectedPatient.birth_date && <span><small>Nacimiento</small>{new Date(`${selectedPatient.birth_date}T12:00:00`).toLocaleDateString("es-AR")}</span>}
					</div>}
					{(selectedOwner?.phone || selectedOwner?.email) && (
						<div className={styles.ownerDetails}>
							{selectedOwner.phone && <span><Phone size={14} />{selectedOwner.phone}</span>}
							{selectedOwner.email && <span><Mail size={14} />{selectedOwner.email}</span>}
						</div>
					)}
					{selectedPatient.allergies && (
						<div className={styles.allergies}>
							<AlertTriangle size={17} aria-hidden="true" />
							<p><strong>Alergias y alertas</strong><span>{selectedPatient.allergies}</span></p>
						</div>
					)}
						</div>
						<form className={styles.recordForm} onSubmit={(event) => void handleCreateRecord(event)}>
					<div className={styles.recordFormHeader}>
						<span className={styles.sectionIcon}><ClipboardPlus size={19} /></span>
						<div><p className="eyebrow">Seguimiento</p><h3>Nueva consulta</h3></div>
					</div>
					<label className="field">Fecha y hora<input type="datetime-local" value={visitedAt} onChange={(event) => setVisitedAt(event.target.value)} required /></label>
					<label className={`field ${styles.reasonField}`}>Motivo de consulta<textarea rows={2} value={reason} onChange={(event) => setReason(event.target.value)} maxLength={1000} required placeholder="Describí el motivo principal de la visita" /></label>
					<label className="field">Diagnóstico<textarea rows={2} value={diagnosis} onChange={(event) => setDiagnosis(event.target.value)} maxLength={2000} placeholder="Diagnóstico clínico" /></label>
					<label className="field">Tratamiento<textarea rows={2} value={treatment} onChange={(event) => setTreatment(event.target.value)} maxLength={2000} placeholder="Indicaciones y tratamiento" /></label>
					<label className="field">Medicación<textarea rows={2} value={medication} onChange={(event) => setMedication(event.target.value)} maxLength={1000} placeholder="Medicamentos recetados" /></label>
					<label className="field">Observaciones<textarea rows={2} value={recordNotes} onChange={(event) => setRecordNotes(event.target.value)} maxLength={2000} placeholder="Notas adicionales" /></label>
					<div className={styles.formActions}><button className="button-primary" type="submit" disabled={isSaving}>{isSaving ? <Loading label="Guardando..." inline size="sm" /> : <><ClipboardPlus size={16} /> Guardar consulta</>}</button></div>
						</form>
						<div className={styles.timeline}>
					<div className={styles.timelineHeader}>
						<div><p className="eyebrow">Registro clínico</p><h3>Consultas</h3></div>
						<span className={styles.recordCount}>{records.length} {records.length === 1 ? "consulta" : "consultas"}</span>
					</div>
					{records.length === 0 ? (
						<div className={styles.noRecords}>
							<CalendarDays size={22} aria-hidden="true" />
							<span>Todavía no hay consultas en esta historia.</span>
						</div>
					) : (
						<div className={styles.recordList}>{records.map((record) => <article className={styles.record} key={record.id}>
							<div className={styles.recordDate}><CalendarDays size={15} /><time>{formatDate(record.visited_at)}</time></div>
							<div className={styles.recordContent}>
								<h4>{record.reason}</h4>
								{record.diagnosis && <p><strong>Diagnóstico</strong>{record.diagnosis}</p>}
								{record.treatment && <p><strong>Tratamiento</strong>{record.treatment}</p>}
								{record.medication && <p><strong>Medicación</strong>{record.medication}</p>}
								{record.notes && <p><strong>Observaciones</strong>{record.notes}</p>}
							</div>
						</article>)}</div>
					)}
						</div>
			</> : <div className={styles.noSelection}>
				<span className={styles.noSelectionIcon}><Stethoscope size={25} /></span>
				<p className="eyebrow">Historia clínica</p>
				<h2>Seleccioná un {patientLabel}</h2>
				<p>Elegí una ficha del directorio para consultar sus datos y cargar una visita.</p>
				{patients.length === 0 && !isLoading && <button className="button-secondary" type="button" onClick={() => setShowPatientForm(true)}><Plus size={16} /> Registrar {patientLabel}</button>}
			</div>}
				</section>
			</div>
		</section>
	);
}