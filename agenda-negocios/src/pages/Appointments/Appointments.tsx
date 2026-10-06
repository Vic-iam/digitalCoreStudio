import { Fragment, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { CalendarDays, CalendarPlus, ChevronLeft, ChevronRight, Clock3, PauseCircle, Plus } from "lucide-react";
import Select from "react-select";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import { Link } from "react-router";
import Swal from "sweetalert2";
import withReactContent from "sweetalert2-react-content";
import { getMyBusiness } from "../../services/businesses.service";
import {
  getAppointments,
  createAppointment,
  deleteAppointment,
  updateAppointment,
  updateAppointmentStatus,
  getAvailabilityBlocks,
  createAvailabilityBlock,
  deleteAvailabilityBlock,
} from "../../services/appointments.service";
import { createClient, getClients } from "../../services/clients.service";
import { getProfessionals } from "../../services/professionals.service";
import { createService, getServices } from "../../services/services.service";
import { createCashRegisterEntry } from "../../services/cash-register.service";
import type { Appointment, AvailabilityBlock, Client, Professional, Service } from "../../types";
import Loading from "../../components/Loading/Loading";
import styles from "./Style/Appointments.module.css";
import { formatCurrency, type CurrencyCode } from "../../lib/currency";
import { getBusinessTimeSlots, getScheduleForDate, minutesToTime, timeToMinutes } from "../../lib/working-hours";
import type { Business } from "../../types";
import { supabase } from "../../lib/supabase";

type ViewMode = "week" | "day" | "list" | "slots";
type SelectOption = { value: string; label: string };

const ReactSwal = withReactContent(Swal);

const statusLabels: Record<Appointment["status"], string> = {
  pending: "Pendiente",
  confirmed: "Confirmado",
  completed: "Completado",
  cancelled: "Cancelado",
};

function statusSelectorClass(status: Appointment["status"]) {
  if (status === "pending") return "statusPending";
  if (status === "cancelled") return "statusCancelled";
  return "statusConfirmed";
}

const dateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

function isPastAppointment(appointment: Appointment) {
  return new Date(appointment.starts_at).getTime() < Date.now();
}

function currentTimeKey() {
  const now = new Date();
  const roundedMinutes = Math.ceil(now.getMinutes() / 5) * 5;
  now.setMinutes(roundedMinutes, 0, 0);
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

function isPastSlot(day: Date, slot: string) {
  return new Date(`${dateKey(day)}T${slot}:00`).getTime() < Date.now();
}

function startOfWeek(value: string) {
  const date = new Date(`${value}T12:00:00`);
  const day = date.getDay();
  date.setDate(date.getDate() - (day === 0 ? 6 : day - 1));
  return date;
}

function formatTime(value: string) {
  return new Date(value).toLocaleTimeString("es-AR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDay(value: Date) {
  return value.toLocaleDateString("es-AR", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

function dateFromKey(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
  return date.getFullYear() === Number(match[1]) &&
    date.getMonth() === Number(match[2]) - 1 &&
    date.getDate() === Number(match[3])
    ? date
    : null;
}

function timeFromValue(value: string) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return date;
}

function timeKeyFromDate(value: Date | null) {
  if (!value || Number.isNaN(value.getTime())) return "";
  return `${String(value.getHours()).padStart(2, "0")}:${String(value.getMinutes()).padStart(2, "0")}`;
}

export default function Appointments() {
  const [selectedDate, setSelectedDate] = useState(dateKey(new Date()));
  const [view, setView] = useState<ViewMode>(() =>
    window.matchMedia("(max-width: 768px)").matches ? "day" : "week",
  );
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [professionals, setProfessionals] = useState<Professional[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [business, setBusiness] = useState<Business | null>(null);
  const [currency, setCurrency] = useState<CurrencyCode>("ARS");
  const [showForm, setShowForm] = useState(false);
  const [showBlockForm, setShowBlockForm] = useState(false);
  const [availabilityBlocks, setAvailabilityBlocks] = useState<AvailabilityBlock[]>([]);
  const [blockDate, setBlockDate] = useState(dateKey(new Date()));
  const [blockStart, setBlockStart] = useState("13:00");
  const [blockEnd, setBlockEnd] = useState("14:00");
  const [blockLabel, setBlockLabel] = useState("Pausa de comida");
  const [editingAppointment, setEditingAppointment] = useState<Appointment | null>(null);
  const [formDate, setFormDate] = useState(dateKey(new Date()));
  const [formTime, setFormTime] = useState("10:00");
  const [clientId, setClientId] = useState("");
  const [professionalId, setProfessionalId] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [notes, setNotes] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isCreatingClient, setIsCreatingClient] = useState(false);
  const [showClientForm, setShowClientForm] = useState(false);
  const [newClientName, setNewClientName] = useState("");
  const [newClientPhone, setNewClientPhone] = useState("");
  const [newClientEmail, setNewClientEmail] = useState("");
  const [showServiceForm, setShowServiceForm] = useState(false);
  const [newServiceName, setNewServiceName] = useState("");
  const [newServiceDescription, setNewServiceDescription] = useState("");
  const [newServiceDuration, setNewServiceDuration] = useState("30");
  const [newServicePrice, setNewServicePrice] = useState("0");
  const [isCreatingService, setIsCreatingService] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [error, setError] = useState("");
  const knownAppointmentIds = useRef(new Set<string>());
  const scheduleScrollRef = useRef<HTMLDivElement>(null);
  const isSubmitDisabled =
    isSaving ||
    services.length === 0 ||
    clients.length === 0 ||
    !clientId ||
    !serviceId ||
    !formDate ||
    !formTime;
  const weekStart = useMemo(() => startOfWeek(selectedDate), [selectedDate]);
  const weekEnd = useMemo(() => {
    const end = new Date(weekStart);
    end.setDate(end.getDate() + 7);
    return end;
  }, [weekStart]);
  const days = useMemo(
    () =>
      Array.from({ length: 7 }, (_, index) => {
        const day = new Date(weekStart);
        day.setDate(day.getDate() + index);
        return day;
      }),
    [weekStart],
  );
  const displayedDays = view === "day"
    ? [dateFromKey(selectedDate) ?? new Date()]
    : days;
  const selectedDayAppointments = useMemo(
    () => appointments.filter(
      (appointment) => dateKey(new Date(appointment.starts_at)) === selectedDate,
    )
      .filter((appointment) => appointment.status !== "cancelled")
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at)),
    [appointments, selectedDate],
  );
  const professionalWorkload = useMemo(() => {
    const groups = professionals.map((professional) => ({
      id: professional.id,
      name: professional.name,
      appointments: selectedDayAppointments.filter(
        (appointment) => appointment.professional_id === professional.id,
      ),
    }));
    const unassigned = selectedDayAppointments.filter(
      (appointment) => !appointment.professional_id,
    );
    if (unassigned.length > 0) {
      groups.push({ id: "unassigned", name: "Sin profesional asignado", appointments: unassigned });
    }
    return groups.sort(
      (first, second) =>
        second.appointments.length - first.appointments.length ||
        first.name.localeCompare(second.name),
    );
  }, [professionals, selectedDayAppointments]);
  const professionalsWithAppointments = professionalWorkload.filter(
    (group) => group.id !== "unassigned" && group.appointments.length > 0,
  ).length;
  const maxProfessionalAppointments = Math.max(
    0,
    ...professionalWorkload.map((group) => group.appointments.length),
  );
  const timeSlots = useMemo(
    () => getBusinessTimeSlots(business?.working_hours ?? {}),
    [business],
  );
  const shouldHidePastSlots = view === "day" || view === "slots";
  const scheduleDate = view === "day"
    ? displayedDays[0]
    : dateFromKey(selectedDate) ?? new Date();
  const visibleTimeSlots = shouldHidePastSlots
    ? timeSlots.filter(
        (slot) => !isPastSlot(scheduleDate, slot) || Boolean(appointmentAt(scheduleDate, slot)),
      )
    : timeSlots;

  useEffect(() => {
    const mobileViewport = window.matchMedia("(max-width: 768px)");
    const switchToDayView = (event: MediaQueryListEvent) => {
      if (event.matches) {
        setView((current) => current === "week" ? "day" : current);
      }
    };
    mobileViewport.addEventListener("change", switchToDayView);
    return () => mobileViewport.removeEventListener("change", switchToDayView);
  }, []);

  useEffect(() => {
    if (showForm || showBlockForm) return;
    if (!scheduleScrollRef.current) return;
    const now = new Date();
    const currentHourStr = `${String(now.getHours()).padStart(2, "0")}:00`;
    const targetElement = scheduleScrollRef.current.querySelector<HTMLElement>(`[data-slot="${currentHourStr}"]`);
    if (targetElement) {
      const topPos = targetElement.offsetTop - 64;
      scheduleScrollRef.current.scrollTop = Math.max(0, topPos);
    } else {
      const firstActiveSlot = scheduleScrollRef.current.querySelector<HTMLElement>('.schedule-appointment, .free-slot:not(.past)');
      if (firstActiveSlot) {
        const topPos = firstActiveSlot.offsetTop - 64;
        scheduleScrollRef.current.scrollTop = Math.max(0, topPos);
      }
    }
  }, [view, selectedDate, visibleTimeSlots, showForm, showBlockForm]);
  const formSchedule = business
    ? getScheduleForDate(business.working_hours, dateFromKey(formDate) ?? new Date())
    : undefined;
  const blockSchedule = business
    ? getScheduleForDate(business.working_hours, dateFromKey(blockDate) ?? new Date())
    : undefined;
  const selectedService = services.find((service) => service.id === serviceId);
  const clientOptions: SelectOption[] = clients.map((client) => ({
    value: client.id,
    label: client.name,
  }));
  const serviceOptions: SelectOption[] = services.map((service) => ({
    value: service.id,
    label: service.name,
  }));
  const professionalOptions: SelectOption[] = professionals.map((professional) => ({
    value: professional.id,
    label: professional.name,
  }));
  const selectStyles = {
    control: (base: object) => ({
      ...base,
      minHeight: 44,
      borderColor: "#cdddea",
      borderRadius: 10,
      boxShadow: "none",
      backgroundColor: "#fbfdff",
    }),
    menu: (base: object) => ({ ...base, zIndex: 30, borderRadius: 10 }),
  };

  useEffect(() => {
    void (async () => {
      try {
        const business = await getMyBusiness();
        if (!business) {
          setError("No se encontró un negocio activo para este usuario.");
          return;
        }
        setBusiness(business);
        setCurrency(business.currency_code ?? "ARS");
        const [appointmentList, blockList, clientList, serviceList, professionalList] = await Promise.all([
          getAppointments(business.id),
          getAvailabilityBlocks(business.id),
          getClients(business.id),
          getServices(business.id),
          getProfessionals(business.id),
        ]);
        const activeServices = serviceList.filter(
          (service) => service.active && service.kind !== "product",
        );
        setAppointments(appointmentList);
        knownAppointmentIds.current = new Set(appointmentList.map((appointment) => appointment.id));
        setAvailabilityBlocks(blockList);
        setClients(clientList);
        const activeProfessionals = professionalList.filter((professional) => professional.active);
        setProfessionals(activeProfessionals);
        setServices(activeServices);
        setClientId((current) => current || clientList[0]?.id || "");
        setServiceId((current) => current || activeServices[0]?.id || "");
        setProfessionalId((current) => current || activeProfessionals[0]?.id || "");
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "No se pudo cargar la agenda",
        );
      }
    })();
  }, [weekEnd, weekStart]);

  useEffect(() => {
    if (!business) return;

    const channel = supabase
      .channel(`appointments-${business.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "appointments",
          filter: `business_id=eq.${business.id}`,
        },
        async (payload) => {
          const newAppointmentId = String(payload.new.id);
          if (knownAppointmentIds.current.has(newAppointmentId)) return;

          const refreshedAppointments = await getAppointments(business.id);
          const newAppointment = refreshedAppointments.find(
            (appointment) => appointment.id === newAppointmentId,
          );
          knownAppointmentIds.current = new Set(
            refreshedAppointments.map((appointment) => appointment.id),
          );
          setAppointments(refreshedAppointments);
          void newAppointment;
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [business]);

  useEffect(() => {
    if (showForm || showBlockForm) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [showForm, showBlockForm]);

  useEffect(() => {
    if (!showForm) return;
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setShowForm(false);
        setEditingAppointment(null);
      }
    }
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [showForm]);

  function appointmentsForDay(day: Date) {
    return appointments.filter(
      (appointment) =>
        dateKey(new Date(appointment.starts_at)) === dateKey(day),
    );
  }

  function appointmentAt(day: Date, slot: string) {
    return appointmentsAt(day, slot)[0];
  }

  function appointmentsAt(day: Date, slot: string) {
    const slotDate = new Date(`${dateKey(day)}T${slot}:00`);
    return appointmentsForDay(day).filter((appointment) => {
      if (appointment.status === "cancelled") return false;
      const start = new Date(appointment.starts_at).getTime();
      const end = new Date(appointment.ends_at).getTime();
      return slotDate.getTime() >= start && slotDate.getTime() < end;
    });
  }

  function hasAvailableProfessional(day: Date, slot: string) {
    const start = new Date(`${dateKey(day)}T${slot}:00`).getTime();
    const selectedDuration =
      services.find((service) => service.id === serviceId)?.duration_minutes ?? 30;
    const end = start + Math.max(30, selectedDuration) * 60 * 1000;

    return professionals.some((professional) =>
      !appointments.some((appointment) => {
        if (
          appointment.status === "cancelled" ||
          (appointment.professional_id && appointment.professional_id !== professional.id)
        ) {
          return false;
        }
        return (
          start < new Date(appointment.ends_at).getTime() &&
          end > new Date(appointment.starts_at).getTime()
        );
      }),
    );
  }

  function blockAt(day: Date, slot: string) {
    const slotDate = new Date(`${dateKey(day)}T${slot}:00`).getTime();
    return availabilityBlocks.find((block) => {
      return slotDate >= new Date(block.starts_at).getTime() && slotDate < new Date(block.ends_at).getTime();
    });
  }

  function isWithinBusinessHours(day: Date, slot: string) {
    const schedule = business ? getScheduleForDate(business.working_hours, day) : undefined;
    if (!schedule?.enabled) return false;
    return timeToMinutes(slot) < timeToMinutes(schedule.close) &&
      timeToMinutes(slot) >= timeToMinutes(schedule.open);
  }

  async function handleBlockCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (blockEnd <= blockStart) {
      setError("La hora de finalización debe ser posterior a la hora de inicio.");
      return;
    }
    try {
      setIsSaving(true);
      const business = await getMyBusiness();
      if (!business) throw new Error("No se encontró un negocio activo.");
      const block = await createAvailabilityBlock({
        business_id: business.id,
        starts_at: new Date(`${blockDate}T${blockStart}:00`).toISOString(),
        ends_at: new Date(`${blockDate}T${blockEnd}:00`).toISOString(),
        label: blockLabel,
      });
      setAvailabilityBlocks((current) => [...current, block].sort((a, b) => a.starts_at.localeCompare(b.starts_at)));
      setShowBlockForm(false);
      setSuccessMessage("Pausa bloqueada en la agenda.");
    } catch (blockError) {
      setError(blockError instanceof Error ? blockError.message : "No se pudo crear la pausa.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleBlockDelete(block: AvailabilityBlock) {
    try {
      await deleteAvailabilityBlock(block.id);
      setAvailabilityBlocks((current) => current.filter((item) => item.id !== block.id));
      setSuccessMessage("Pausa eliminada.");
    } catch (blockError) {
      setError(blockError instanceof Error ? blockError.message : "No se pudo eliminar la pausa.");
    }
  }

  function professionalName(id: string | null) {
    return professionals.find((professional) => professional.id === id)?.name ?? "Sin profesional";
  }

  function shiftCalendar(amount: number) {
    const next = new Date(view === "day" ? `${selectedDate}T12:00:00` : weekStart);
    next.setDate(next.getDate() + amount * (view === "day" ? 1 : 7));
    setSelectedDate(dateKey(next));
  }

  function openBooking(date = selectedDate, time?: string) {
    setError("");
    setSuccessMessage("");
    setEditingAppointment(null);
    setFormDate(date);
    setFormTime(time ?? (date === dateKey(new Date()) ? currentTimeKey() : "10:00"));
    if (time) {
      const start = new Date(`${date}T${time}:00`).getTime();
      const selectedDuration =
        services.find((service) => service.id === serviceId)?.duration_minutes ?? 30;
      const end = start + Math.max(30, selectedDuration) * 60 * 1000;
      const availableProfessional = professionals.find((professional) =>
        !appointments.some((appointment) => {
          if (
            appointment.status === "cancelled" ||
            (appointment.professional_id && appointment.professional_id !== professional.id)
          ) {
            return false;
          }
          return (
            start < new Date(appointment.ends_at).getTime() &&
            end > new Date(appointment.starts_at).getTime()
          );
        }),
      );
      if (availableProfessional) setProfessionalId(availableProfessional.id);
    }
    setNotes("");
    setShowForm(true);
  }

  function openAppointmentEditor(appointment: Appointment) {
    setError("");
    setSuccessMessage("");
    setEditingAppointment(appointment);
    setFormDate(dateKey(new Date(appointment.starts_at)));
    setFormTime(timeKeyFromDate(new Date(appointment.starts_at)));
    setClientId(appointment.client_id);
    setProfessionalId(appointment.professional_id ?? "");
    setServiceId(appointment.service_id);
    setNotes(appointment.notes ?? "");
    setShowClientForm(false);
    setShowServiceForm(false);
    setShowForm(true);
  }

  async function handleClientCreate() {
    const clientName = newClientName.trim();
    const clientPhone = newClientPhone.trim();
    const clientEmail = newClientEmail.trim();

    if (!clientName) {
      setError("Completá el nombre del cliente para continuar.");
      return;
    }

    if (clientEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clientEmail)) {
      setError("Ingresá un email válido para el cliente.");
      return;
    }

    try {
      setIsCreatingClient(true);
      setError("");
      setSuccessMessage("");
      const business = await getMyBusiness();
      if (!business) {
        setError("No se encontró un negocio activo para este usuario.");
        return;
      }

      const client = await createClient({
        business_id: business.id,
        name: clientName,
        phone: clientPhone || null,
        email: clientEmail || null,
        notes: null,
      });

      setClients((current) =>
        [...current, client].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setClientId(client.id);
      setNewClientName("");
      setNewClientPhone("");
      setNewClientEmail("");
      setSuccessMessage(`Cliente creado: ${client.name}`);
      setShowClientForm(false);
    } catch (createError) {
      setError(
        createError instanceof Error
          ? createError.message
          : "No se pudo crear el cliente",
      );
    } finally {
      setIsCreatingClient(false);
    }
  }

  async function handleServiceCreate() {
    const serviceName = newServiceName.trim();
    const durationMinutes = Number(newServiceDuration);
    const priceValue = Number(newServicePrice);

    if (!serviceName) {
      setError("Completá el nombre del servicio para continuar.");
      return;
    }

    if (!Number.isFinite(durationMinutes) || durationMinutes < 0) {
      setError("La duración del servicio no puede ser negativa.");
      return;
    }

    if (!Number.isFinite(priceValue) || priceValue < 0) {
      setError("El precio del servicio no es válido.");
      return;
    }

    try {
      setIsCreatingService(true);
      setError("");
      setSuccessMessage("");
      const business = await getMyBusiness();
      if (!business) {
        setError("No se encontró un negocio activo para este usuario.");
        return;
      }

      const service = await createService({
        business_id: business.id,
        name: serviceName,
        description: newServiceDescription.trim() || null,
        kind: "service",
        duration_minutes: Math.round(durationMinutes),
        price: Number(priceValue.toFixed(2)),
        active: true,
      });

      setServices((current) =>
        [...current, service].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setServiceId(service.id);
      setNewServiceName("");
      setNewServiceDescription("");
      setNewServiceDuration("30");
      setNewServicePrice("0");
      setSuccessMessage(`Servicio creado: ${service.name}`);
      setShowServiceForm(false);
    } catch (createError) {
      setError(
        createError instanceof Error
          ? createError.message
          : "No se pudo crear el servicio",
      );
    } finally {
      setIsCreatingService(false);
    }
  }

  async function handleBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!clientId || !serviceId || !professionalId) {
      setError("Elegí cliente, servicio y profesional antes de reservar el turno.");
      return;
    }

    const service = services.find((item) => item.id === serviceId);
    if (!service) {
      setError("El servicio seleccionado no está disponible.");
      return;
    }

    try {
      const business = await getMyBusiness();
      if (!business) {
        setError("No se encontró un negocio activo para este usuario.");
        return;
      }
      const start = new Date(`${formDate}T${formTime}:00`);
      const bookingDuration = service.duration_minutes > 0 ? service.duration_minutes : 30;
      const end = new Date(start.getTime() + bookingDuration * 60 * 1000);
      const schedule = business
        ? getScheduleForDate(business.working_hours, new Date(`${formDate}T12:00:00`))
        : undefined;
      if (
        !schedule?.enabled ||
        timeToMinutes(formTime) < timeToMinutes(schedule.open) ||
        timeToMinutes(formTime) + bookingDuration > timeToMinutes(schedule.close)
      ) {
        setError("El turno queda fuera del horario de atención configurado.");
        return;
      }
      const overlapsBlock = availabilityBlocks.some((block) => {
        return start.getTime() < new Date(block.ends_at).getTime() && end.getTime() > new Date(block.starts_at).getTime();
      });
      if (overlapsBlock) {
        setError("Ese horario está bloqueado como pausa o comida.");
        return;
      }
      const clientHasConflict = appointments.some((appointment) => {
        if (appointment.client_id !== clientId || appointment.status === "cancelled") {
          return false;
        }
        if (editingAppointment?.id === appointment.id) return false;
        const appointmentStart = new Date(appointment.starts_at).getTime();
        const appointmentEnd = new Date(appointment.ends_at).getTime();
        return start.getTime() < appointmentEnd && end.getTime() > appointmentStart;
      });
      if (clientHasConflict) {
        setError("Este cliente ya tiene un turno que se superpone con ese horario.");
        return;
      }
      const professionalHasConflict = appointments.some((appointment) => {
        if (
          (appointment.professional_id !== null &&
            appointment.professional_id !== professionalId) ||
          appointment.status === "cancelled" ||
          editingAppointment?.id === appointment.id
        ) {
          return false;
        }
        return (
          start.getTime() < new Date(appointment.ends_at).getTime() &&
          end.getTime() > new Date(appointment.starts_at).getTime()
        );
      });
      if (professionalHasConflict) {
        setError("Ese profesional ya tiene un turno en ese horario. Elegí otro profesional u horario.");
        return;
      }

      if (start.getTime() < Date.now()) {
        const confirmation = await ReactSwal.fire({
          title: "La hora ya pasó",
          text: "El turno comenzará en una hora anterior a la actual. ¿Seguro que querés continuar?",
          icon: "warning",
          showCancelButton: true,
          confirmButtonText: "Sí, registrar turno",
          cancelButtonText: "Cancelar",
          reverseButtons: true,
          focusCancel: true,
        });
        if (!confirmation.isConfirmed) return;
      }

      setIsSaving(true);
      setError("");
      if (editingAppointment) {
        const appointment = await updateAppointment({
          id: editingAppointment.id,
          client_id: clientId,
          service_id: serviceId,
          professional_id: professionalId,
          starts_at: start.toISOString(),
          ends_at: end.toISOString(),
          price: service.price,
          notes: notes || null,
        });
        setAppointments((current) =>
          current
            .map((item) => (item.id === appointment.id ? appointment : item))
            .sort((a, b) => a.starts_at.localeCompare(b.starts_at)),
        );
        setSuccessMessage("Turno actualizado correctamente.");
      } else {
        const appointment = await createAppointment({
          business_id: business.id,
          client_id: clientId,
          service_id: serviceId,
          professional_id: professionalId,
          starts_at: start.toISOString(),
          ends_at: end.toISOString(),
          price: service.price,
          notes: notes || null,
        });
        setAppointments((current) =>
          [...current, appointment].sort((a, b) =>
            a.starts_at.localeCompare(b.starts_at),
          ),
        );
        knownAppointmentIds.current.add(appointment.id);
      }
      setNotes("");
      setShowForm(false);
      setEditingAppointment(null);
    } catch (bookingError) {
      setError(
        bookingError instanceof Error
          ? bookingError.message
          : "No se pudo reservar el turno",
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function changeStatus(id: string, status: Appointment["status"]) {
    try {
      const targetAppointment = appointments.find((item) => item.id === id);
      await updateAppointmentStatus(id, status);

      setAppointments((current) =>
        current.map((item) => (item.id === id ? { ...item, status } : item)),
      );
      setEditingAppointment((current) =>
        current?.id === id ? { ...current, status } : current,
      );

      if (status === "confirmed" && targetAppointment && targetAppointment.status !== "confirmed" && business) {
        const amount = targetAppointment.price || targetAppointment.service?.price || 0;
        if (amount > 0) {
          const dateStr = targetAppointment.starts_at
            ? targetAppointment.starts_at.slice(0, 10)
            : new Date().toISOString().slice(0, 10);
          const serviceName = targetAppointment.service?.name || "Servicio";
          const clientName = targetAppointment.client?.name || "Cliente";

          await createCashRegisterEntry({
            businessId: business.id,
            date: dateStr,
            description: `Turno: ${serviceName} - ${clientName}`,
            amount,
            paymentMethod: "cash",
            clientName: targetAppointment.client?.name ?? null,
            clientEmail: targetAppointment.client?.email ?? null,
            notes: targetAppointment.notes ? `Notas: ${targetAppointment.notes}` : "Registrado al confirmar desde Agenda",
          }).catch(() => undefined);
        }
      }

      setSuccessMessage(
        `Turno marcado como ${statusLabels[status].toLowerCase()}${status === "confirmed" ? " y registrado en caja" : ""}.`,
      );
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : "No se pudo actualizar el turno",
      );
    }
  }

  async function handleDeleteAppointment(appointment: Appointment) {
    const confirmation = await ReactSwal.fire({
      title: "¿Eliminar turno?",
      text: `Se eliminará el turno de ${appointment.client?.name ?? "este cliente"}. Esta acción no se puede deshacer.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Sí, eliminar",
      cancelButtonText: "Cancelar",
      reverseButtons: true,
      focusCancel: true,
    });
    if (!confirmation.isConfirmed) return;

    try {
      setError("");
      await deleteAppointment(appointment.id);
      setAppointments((current) =>
        current.filter((item) => item.id !== appointment.id),
      );
      if (editingAppointment?.id === appointment.id) {
        setShowForm(false);
        setEditingAppointment(null);
      }
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "No se pudo eliminar el turno",
      );
    }
  }

  return (
    <section className={styles.page}>
      <header className="page-header appointments-header">
        <div>
          <p className="eyebrow">Organización diaria</p>
          <h1>Agenda de turnos</h1>
          <p>Gestioná los turnos y horarios disponibles en tiempo real.</p>
        </div>
        <div className="appointment-header-actions">
          <button
            className="button-primary"
            type="button"
            onClick={() => openBooking()}
          >
            <CalendarPlus size={16} /> Nuevo turno
          </button>
          <button
            className="button-secondary"
            type="button"
            onClick={() => {
              setBlockDate(selectedDate);
              setShowBlockForm(true);
            }}
          >
            <PauseCircle size={16} /> Bloquear horario
          </button>
        </div>
      </header>
      {error && <p className="error-message">{error}</p>}
      {successMessage && <p className="success-message">{successMessage}</p>}
      {showBlockForm && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowBlockForm(false);
          }}
        >
          <form className="panel booking-form booking-modal" onSubmit={(event) => void handleBlockCreate(event)} role="dialog" aria-modal="true">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Disponibilidad</p>
                <h2>Bloquear horario</h2>
                <p className="panel-subtitle">Pausas, comida o cualquier horario sin reservas.</p>
              </div>
              <button className="icon-button modal-close" type="button" onClick={() => setShowBlockForm(false)} aria-label="Cerrar">×</button>
            </div>
            <div className="booking-modal-body">
              {error && <p className="error-message" style={{ margin: "12px 24px 0" }}>{error}</p>}
              <div className="form-grid">
                <label className="field">
                  Fecha
                  <DatePicker
                    selected={dateFromKey(blockDate)}
                    onChange={(value: Date | null) => setBlockDate(value ? dateKey(value) : "")}
                    minDate={new Date()}
                    dateFormat="dd/MM/yyyy"
                    placeholderText="Elegí una fecha"
                    showPopperArrow={false}
                    popperProps={{ strategy: "fixed" }}
                    shouldCloseOnSelect
                    required
                  />
                </label>
                <label className="field">
                  Motivo
                  <input value={blockLabel} onChange={(event) => setBlockLabel(event.target.value)} placeholder="Pausa de comida" required />
                </label>
                <label className="field">
                  Desde
                  <DatePicker
                    selected={timeFromValue(blockStart)}
                    onChange={(value: Date | null) => setBlockStart(timeKeyFromDate(value))}
                    showTimeSelect
                    showTimeSelectOnly
                    timeIntervals={15}
                    minTime={blockSchedule?.open ? timeFromValue(blockSchedule.open) ?? undefined : undefined}
                    maxTime={blockSchedule?.close ? timeFromValue(blockSchedule.close) ?? undefined : undefined}
                    timeCaption="Hora"
                    dateFormat="HH:mm"
                    placeholderText="Desde"
                    showPopperArrow={false}
                    popperProps={{ strategy: "fixed" }}
                    shouldCloseOnSelect
                    required
                  />
                </label>
                <label className="field">
                  Hasta
                  <DatePicker
                    selected={timeFromValue(blockEnd)}
                    onChange={(value: Date | null) => setBlockEnd(timeKeyFromDate(value))}
                    showTimeSelect
                    showTimeSelectOnly
                    timeIntervals={15}
                    minTime={blockSchedule?.open ? timeFromValue(blockSchedule.open) ?? undefined : undefined}
                    maxTime={blockSchedule?.close ? timeFromValue(blockSchedule.close) ?? undefined : undefined}
                    timeCaption="Hora"
                    dateFormat="HH:mm"
                    placeholderText="Hasta"
                    showPopperArrow={false}
                    popperProps={{ strategy: "fixed" }}
                    shouldCloseOnSelect
                    required
                  />
                </label>
              </div>
            </div>
            <div className="form-actions">
              <button className="button-primary" type="submit" disabled={isSaving}>Bloquear horario</button>
              <button className="icon-button" type="button" onClick={() => setShowBlockForm(false)}>Cancelar</button>
            </div>
          </form>
        </div>
      )}
      {showForm && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setShowForm(false);
              setEditingAppointment(null);
            }
          }}
        >
          <form
            className="panel booking-form booking-modal"
            onSubmit={(event) => void handleBooking(event)}
            role="dialog"
            aria-modal="true"
            aria-labelledby="booking-title"
          >
            <div className="panel-header">
              <div>
                <p className="eyebrow">
                  {editingAppointment ? "Editar agenda" : "Nueva agenda"}
                </p>
                <h2 id="booking-title">
                  {editingAppointment ? "Editar turno" : "Reservar turno"}
                </h2>
                <p className="panel-subtitle">
                  {editingAppointment
                    ? "Modificá los datos del turno."
                    : "Elegí cliente, motivo, fecha y horario."}
                </p>
              </div>
              <button
                className="icon-button modal-close"
                type="button"
                title="Cerrar"
                aria-label="Cerrar formulario"
                onClick={() => {
                  setShowForm(false);
                  setEditingAppointment(null);
                }}
              >
                ×
              </button>
            </div>
            <div className="booking-modal-body">
              {error && <p className="error-message" style={{ margin: "12px 24px 0" }}>{error}</p>}
              <div className="booking-date-preview">
                <CalendarDays size={18} style={{ color: "var(--business-primary, #102a43)" }} />
                <div>
                  <strong>
                    {new Date(`${formDate}T${formTime}:00`).toLocaleDateString(
                      "es-AR",
                      { weekday: "long", day: "numeric", month: "long" }
                    )}{" "}
                    a las {formTime} hs
                  </strong>
                  <span>
                    Duración: {services.find((service) => service.id === serviceId)?.duration_minutes ?? 30} min
                    {selectedService ? ` · ${formatCurrency(selectedService.price, currency)}` : ""}
                  </span>
                </div>
              </div>
              {editingAppointment && (
                <section className={styles.appointmentDetails} aria-label="Detalle del turno recibido">
                  <div className={styles.appointmentDetailsHeading}>
                    <strong>Datos del turno</strong>
                    <label className={`${styles.statusSelector} ${styles[editingAppointment.status === "pending" ? "statusPending" : editingAppointment.status === "cancelled" ? "statusCancelled" : "statusConfirmed"]}`}>
                      <span className={styles.statusDot} aria-hidden="true" />
                      <select
                        value={editingAppointment.status === "completed" ? "confirmed" : editingAppointment.status}
                        onChange={(event) => void changeStatus(editingAppointment.id, event.target.value as Appointment["status"])}
                        aria-label="Estado del turno"
                      >
                        <option value="pending">Pendiente</option>
                        <option value="confirmed">Confirmado</option>
                        <option value="cancelled">Cancelado</option>
                      </select>
                    </label>
                  </div>
                  <dl className={styles.appointmentDetailsGrid}>
                    <div>
                      <dt>Cliente</dt>
                      <dd>{editingAppointment.client?.name ?? "Sin nombre"}</dd>
                    </div>
                    <div>
                      <dt>Teléfono</dt>
                      <dd>{editingAppointment.client?.phone || "No informado"}</dd>
                    </div>
                    <div>
                      <dt>Correo</dt>
                      <dd>{editingAppointment.client?.email || "No informado"}</dd>
                    </div>
                    <div>
                      <dt>Servicio</dt>
                      <dd>{editingAppointment.service?.name ?? "No informado"}</dd>
                    </div>
                    <div>
                      <dt>Profesional</dt>
                      <dd>{professionalName(editingAppointment.professional_id)}</dd>
                    </div>
                    <div>
                      <dt>Descripción</dt>
                      <dd>{editingAppointment.service?.description || "Sin descripción"}</dd>
                    </div>
                    <div className={styles.appointmentDetailsWide}>
                      <dt>Pedido del cliente</dt>
                      <dd>{editingAppointment.notes || "Sin detalles adicionales"}</dd>
                    </div>
                  </dl>
                </section>
              )}
              <div className="form-grid">
                {/* 1. FECHA Y HORA */}
                <div className={styles.formSectionTitle}>1. Fecha y hora del turno</div>
                <label className="field">
                  <span>Fecha</span>
                  <DatePicker
                    selected={dateFromKey(formDate)}
                    onChange={(value: Date | null) => setFormDate(value ? dateKey(value) : "")}
                    minDate={new Date()}
                    dateFormat="dd/MM/yyyy"
                    placeholderText="Elegí una fecha"
                    showPopperArrow={false}
                    popperProps={{ strategy: "fixed" }}
                    shouldCloseOnSelect
                    required
                  />
                </label>
                <label className="field">
                  <span>Hora</span>
                  <DatePicker
                    selected={timeFromValue(formTime)}
                    onChange={(value: Date | null) => setFormTime(timeKeyFromDate(value))}
                    showTimeSelect
                    showTimeSelectOnly
                    timeIntervals={30}
                    minTime={formSchedule?.open ? timeFromValue(formSchedule.open) ?? undefined : undefined}
                    maxTime={formSchedule?.close && selectedService ? timeFromValue(minutesToTime(timeToMinutes(formSchedule.close) - selectedService.duration_minutes)) ?? undefined : undefined}
                    timeCaption="Hora"
                    dateFormat="HH:mm"
                    placeholderText="Elegí una hora"
                    showPopperArrow={false}
                    popperProps={{ strategy: "fixed" }}
                    shouldCloseOnSelect
                    required
                  />
                </label>

                {/* 2. CLIENTE */}
                <div className={styles.formSectionTitle}>2. Cliente</div>
              <div className="field field-wide">
                <div className={styles.fieldHeader}>
                  <span>Cliente</span>
                  {!showClientForm && (
                    <button
                      className={styles.headerActionButton}
                      type="button"
                      onClick={() => setShowClientForm(true)}
                    >
                      {clients.length === 0 ? "+ Agregar cliente" : "+ Nuevo cliente"}
                    </button>
                  )}
                </div>
                {!showClientForm && (
                  clients.length === 0 ? (
                    <span className="field-empty-message">
                      No hay clientes cargados.
                    </span>
                  ) : (
                    <Select
                      options={clientOptions}
                      value={clientOptions.find((option) => option.value === clientId) ?? null}
                      onChange={(option) => setClientId(option?.value ?? "")}
                      placeholder="Buscar o seleccionar cliente..."
                      noOptionsMessage={() => "No se encontraron clientes"}
                      isSearchable
                      closeMenuOnSelect
                      styles={selectStyles}
                    />
                  )
                )}
                {showClientForm && (
                  <div className={styles.quickAddForm}>
                    <div className={styles.quickAddGrid}>
                      <label className="field">
                        Nombre
                        <input
                          value={newClientName}
                          onChange={(event) => setNewClientName(event.target.value)}
                          placeholder="Ej: María López"
                          required
                        />
                      </label>
                      <label className="field">
                        Teléfono (opcional)
                        <input
                          type="tel"
                          value={newClientPhone}
                          onChange={(event) => setNewClientPhone(event.target.value)}
                          placeholder="Ej: 11 5555 4444"
                        />
                      </label>
                      <label className="field field-wide">
                        Email
                        <input
                          type="email"
                          value={newClientEmail}
                          onChange={(event) => setNewClientEmail(event.target.value)}
                          placeholder="Ej: maria@email.com"
                        />
                      </label>
                    </div>
                    <div className={styles.quickAddActions}>
                      <button
                        className="button-primary"
                        type="button"
                        onClick={() => void handleClientCreate()}
                        disabled={isCreatingClient}
                      >
                        {isCreatingClient ? "Guardando..." : "Guardar cliente"}
                      </button>
                      <button
                        className={styles.cancelLink}
                        type="button"
                        onClick={() => {
                          setShowClientForm(false);
                          setNewClientName("");
                          setNewClientPhone("");
                          setNewClientEmail("");
                        }}
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* 3. SERVICIO Y PROFESIONAL */}
              <div className={styles.formSectionTitle}>3. Servicio y Profesional</div>
              <div className="field field-wide">
                <div className={styles.fieldHeader}>
                  <span>Servicio</span>
                  {!showServiceForm && (
                    <button
                      className={styles.headerActionButton}
                      type="button"
                      onClick={() => setShowServiceForm(true)}
                    >
                      {services.length === 0 ? "+ Agregar servicio" : "+ Nuevo servicio"}
                    </button>
                  )}
                </div>
                {!showServiceForm && (
                  services.length === 0 ? (
                    <span className="field-empty-message">
                      No hay servicios cargados.
                    </span>
                  ) : (
                    <Select
                      options={serviceOptions}
                      value={serviceOptions.find((option) => option.value === serviceId) ?? null}
                      onChange={(option) => setServiceId(option?.value ?? "")}
                      placeholder="Buscar o seleccionar servicio..."
                      noOptionsMessage={() => "No se encontraron servicios"}
                      isSearchable
                      closeMenuOnSelect
                      styles={selectStyles}
                    />
                  )
                )}
                {showServiceForm && (
                  <div className={styles.quickAddForm}>
                    <div className={styles.quickAddGrid}>
                      <label className="field">
                        Nombre
                        <input
                          value={newServiceName}
                          onChange={(event) => setNewServiceName(event.target.value)}
                          placeholder="Ej: Corte + lavado"
                          required
                        />
                      </label>
                      <label className="field">
                        Duración (min)
                        <input
                          type="number"
                          min="5"
                          step="5"
                          value={newServiceDuration}
                          onChange={(event) => setNewServiceDuration(event.target.value)}
                          placeholder="30"
                          required
                        />
                      </label>
                      <label className="field">
                        Precio ({currency})
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={newServicePrice}
                          onChange={(event) => setNewServicePrice(event.target.value)}
                          placeholder={`2500 ${currency}`}
                          required
                        />
                      </label>
                      <label className="field field-wide">
                        Descripción
                        <textarea
                          rows={2}
                          value={newServiceDescription}
                          onChange={(event) => setNewServiceDescription(event.target.value)}
                          placeholder="Breve detalle del servicio"
                        />
                      </label>
                    </div>
                    <div className={styles.quickAddActions}>
                      <button
                        className="button-primary"
                        type="button"
                        onClick={() => void handleServiceCreate()}
                        disabled={isCreatingService}
                      >
                        {isCreatingService ? <Loading label="Guardando..." inline size="sm" /> : "Guardar servicio"}
                      </button>
                      <button
                        className={styles.cancelLink}
                        type="button"
                        onClick={() => {
                          setShowServiceForm(false);
                          setNewServiceName("");
                          setNewServiceDescription("");
                          setNewServiceDuration("30");
                          setNewServicePrice("0");
                        }}
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="field field-wide">
                <div className={styles.fieldHeader}>
                  <span>Profesional</span>
                  <Link to="/profesionales" className={styles.headerActionLink}>
                    + Crear profesional
                  </Link>
                </div>
                {professionals.length === 0 ? (
                  <span className="field-empty-message">
                    Primero agregá profesionales desde la sección Profesionales.
                  </span>
                ) : (
                  <Select
                    options={professionalOptions}
                    value={professionalOptions.find((option) => option.value === professionalId) ?? null}
                    onChange={(option) => setProfessionalId(option?.value ?? "")}
                    placeholder="Buscar o seleccionar profesional..."
                    noOptionsMessage={() => "No se encontraron profesionales"}
                    isSearchable
                    closeMenuOnSelect
                    styles={selectStyles}
                  />
                )}
              </div>
                <div className={styles.formSectionTitle}>4. Notas adicionales</div>
                <label className="field field-wide">
                  <span>Notas</span>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    placeholder="Información adicional del turno"
                  />
                </label>
              </div>
            </div>
            <div className="form-actions">
              <button
                className="button-primary"
                type="submit"
                disabled={isSubmitDisabled}
              >
                {isSaving ? (
                  <Loading label={editingAppointment ? "Guardando cambios..." : "Reservando..."} inline size="sm" />
                ) : editingAppointment ? (
                  "Guardar cambios"
                ) : (
                  "Reservar turno"
                )}
              </button>
              {editingAppointment && (
                <button
                  className="icon-button"
                  type="button"
                  onClick={() => void handleDeleteAppointment(editingAppointment)}
                >
                  Eliminar turno
                </button>
              )}
            </div>
          </form>
        </div>
      )}
      {/* Unified Control Toolbar */}
      <div className="agenda-toolbar">
        <div className="appointment-tabs">
          <button
            className={view === "week" ? "active" : ""}
            type="button"
            onClick={() => setView("week")}
          >
            Semana
          </button>
          <button
            className={view === "day" ? "active" : ""}
            type="button"
            onClick={() => setView("day")}
          >
            Día
          </button>
          <button
            className={view === "list" ? "active" : ""}
            type="button"
            onClick={() => setView("list")}
          >
            Lista
          </button>
          <button
            className={view === "slots" ? "active" : ""}
            type="button"
            onClick={() => setView("slots")}
          >
            Horarios libres
          </button>
        </div>

        <div className="agenda-date-controls">
          <button
            className="today-button"
            type="button"
            onClick={() => setSelectedDate(dateKey(new Date()))}
            title="Ir al día de hoy"
          >
            Hoy
          </button>

          <div className="appointment-navigation">
            <button
              className="icon-button"
              type="button"
              title="Anterior"
              aria-label="Anterior"
              onClick={() => shiftCalendar(-1)}
            >
              <ChevronLeft size={18} />
            </button>
            <span className="date-range-badge">
              <CalendarDays size={15} />
              <strong>
                {view === "day"
                  ? formatDay(displayedDays[0])
                  : `${formatDay(weekStart)} - ${formatDay(new Date(weekEnd.getTime() - 86400000))}`}
              </strong>
            </span>
            <button
              className="icon-button"
              type="button"
              title="Siguiente"
              aria-label="Siguiente"
              onClick={() => shiftCalendar(1)}
            >
              <ChevronRight size={18} />
            </button>
          </div>

          {view === "day" && (
            <label className="schedule-date-picker">
              <input
                type="date"
                value={selectedDate}
                onChange={(event) => setSelectedDate(event.target.value)}
              />
            </label>
          )}
        </div>
      </div>

      {(view === "week" || view === "day") && (
        <>
        <div className="panel schedule-panel">
          <div className="schedule-summary">
            <div className="schedule-summary-info">
              <h2>
                {view === "day"
                  ? `Día ${formatDay(displayedDays[0])}`
                  : `Semana del ${formatDay(weekStart)} al ${formatDay(new Date(weekEnd.getTime() - 86400000))}`}
              </h2>
              <span>
                <Clock3 size={14} /> Horarios configurados del negocio
              </span>
            </div>
            <div className="schedule-summary-stats">
              <span className="stat-badge">
                <strong>{appointments.length}</strong> turnos registrados
              </span>
            </div>
          </div>

          <div
            className={`schedule-scroll ${view === "day" ? "day-scroll" : ""}`}
            ref={scheduleScrollRef}
          >
            <div className={`schedule-grid ${view === "day" ? "day-view" : ""}`}>
              <div className="schedule-time-column" />
              {displayedDays.map((day) => {
                const dayAppointments = appointmentsForDay(day);
                const freeCount = visibleTimeSlots.filter(
                  (slot) => isWithinBusinessHours(day, slot) && hasAvailableProfessional(day, slot) && !blockAt(day, slot),
                ).length;
                const isToday = dateKey(day) === dateKey(new Date());

                return (
                  <div
                    className={`schedule-day-heading ${isToday ? "today" : ""}`}
                    key={dateKey(day)}
                  >
                    <div className="day-heading-top">
                      <span>
                        {day.toLocaleDateString("es-AR", { weekday: "short" })}
                      </span>
                      {isToday && <span className="today-chip">Hoy</span>}
                    </div>
                    <strong>{day.getDate()}</strong>
                    <small>
                      {dayAppointments.length} turnos · {freeCount} libres
                    </small>
                  </div>
                );
              })}

              {visibleTimeSlots.map((slot) => (
                <Fragment key={`slot-${slot}`}>
                  <div className="schedule-time" data-slot={slot}>{slot}</div>

                  {displayedDays.map((day) => {
                    const slotAppointments = appointmentsAt(day, slot);
                    const block = blockAt(day, slot);
                    const withinBusinessHours = isWithinBusinessHours(day, slot);
                    const pastSlot = isPastSlot(day, slot);

                    return slotAppointments.length > 0 ? (
                      <div
                        className={`schedule-slot-stack ${slotAppointments.length > 1 ? "has-parallel" : ""}`}
                        key={`${dateKey(day)}-${slot}`}
                      >
                        {slotAppointments.length > 1 && (
                          <div
                            className="schedule-parallel-heading"
                            aria-label={`${slotAppointments.length} turnos simultáneos`}
                          >
                            <span><Clock3 size={12} /> Simultáneos</span>
                            <strong>{slotAppointments.length}</strong>
                          </div>
                        )}
                        {slotAppointments.map((appointment) => {
                          const appointmentPast = isPastAppointment(appointment);
                          return (
                            <button
                              className={`schedule-appointment ${appointment.status} ${appointmentPast ? "past" : ""}`}
                              type="button"
                              disabled={appointmentPast}
                              key={appointment.id}
                              onClick={() => openAppointmentEditor(appointment)}
                              aria-label={`Editar turno de ${appointment.client?.name ?? "cliente"}`}
                            >
                              <div className="appointment-time-tag">
                                {formatTime(appointment.starts_at)}
                              </div>
                              <strong className="appointment-client-name">
                                {appointment.client?.name ?? "Cliente"}
                              </strong>
                              <span className="appointment-service-name">
                                {appointment.service?.name ?? "Servicio"}
                              </span>
                              {appointment.professional_id && (
                                <small className="appointment-prof-name">
                                  {professionalName(appointment.professional_id)}
                                </small>
                              )}
                            </button>
                          );
                        })}
                        {withinBusinessHours &&
                          hasAvailableProfessional(day, slot) &&
                          !block &&
                          !pastSlot && (
                          <button
                            className="free-slot add-parallel-slot"
                            type="button"
                            onClick={() => openBooking(dateKey(day), slot)}
                            title={`Agregar otro turno a las ${slot}`}
                          >
                            <Plus size={13} /> Otro turno
                          </button>
                        )}
                      </div>
                    ) : !withinBusinessHours ? (
                      <div className="closed-slot" key={`${dateKey(day)}-${slot}`}>
                        <span>Cerrado</span>
                      </div>
                    ) : block ? (
                      <button className="blocked-slot" type="button" key={`${dateKey(day)}-${slot}`} onClick={() => void handleBlockDelete(block)} title="Eliminar bloqueo">
                        <PauseCircle size={13} />
                        <strong>{slot}</strong>
                        <span>{block.label ?? "Pausa"}</span>
                      </button>
                    ) : (
                      <button
                        className={`free-slot ${pastSlot ? "past" : ""}`}
                        type="button"
                        disabled={pastSlot}
                        key={`${dateKey(day)}-${slot}`}
                        onClick={() => openBooking(dateKey(day), slot)}
                        title={pastSlot ? "Horario pasado" : `Reservar a las ${slot}`}
                      >
                        <span className="free-slot-content">
                          <Plus size={13} />
                          <small>{slot}</small>
                        </span>
                      </button>
                    );
                  })}
                </Fragment>
              ))}
            </div>
          </div>
        </div>
        {view === "day" && (
          <section className="professional-workload" aria-labelledby="professional-workload-title">
            <div className="professional-workload-header">
              <div>
                <p className="eyebrow">Distribución del día</p>
                <h2 id="professional-workload-title">Turnos por profesional</h2>
              </div>
              <div className="professional-workload-summary" aria-label="Resumen de turnos por profesional">
                <span><strong>{professionals.length}</strong> profesionales</span>
                <span><strong>{selectedDayAppointments.length}</strong> turnos</span>
                <span><strong>{professionalsWithAppointments}</strong> con agenda</span>
              </div>
            </div>
            <div className="professional-workload-grid">
              {professionalWorkload.length === 0 ? (
                <p className="empty-state">No hay profesionales activos cargados.</p>
              ) : professionalWorkload.map((group) => (
                <article className="professional-workload-card" key={group.id}>
                  <div className="professional-workload-card-header">
                    <div className="professional-workload-person">
                      <span className="professional-workload-avatar" aria-hidden="true">
                        {group.name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()}
                      </span>
                      <h3>{group.name}</h3>
                    </div>
                    <span className="professional-workload-count">
                      {group.appointments.length} {group.appointments.length === 1 ? "turno" : "turnos"}
                    </span>
                  </div>
                  <div
                    className="professional-workload-meter"
                    role="meter"
                    aria-label={`Carga de ${group.name}`}
                    aria-valuemin={0}
                    aria-valuemax={Math.max(1, maxProfessionalAppointments)}
                    aria-valuenow={group.appointments.length}
                  >
                    <span
                      style={{
                        width: `${maxProfessionalAppointments ? (group.appointments.length / maxProfessionalAppointments) * 100 : 0}%`,
                      }}
                    />
                  </div>
                  {group.appointments.length === 0 ? (
                    <p className="professional-workload-empty">Agenda libre</p>
                  ) : (
                    <div className="professional-client-list">
                      {group.appointments.map((appointment) => (
                        <button
                          className="professional-client-item"
                          type="button"
                          key={appointment.id}
                          onClick={() => openAppointmentEditor(appointment)}
                        >
                          <span>
                            <strong>{appointment.client?.name ?? "Cliente"}</strong>
                            <small>{appointment.service?.name ?? "Servicio"}</small>
                          </span>
                          <span className="professional-client-time">
                            <strong>{formatTime(appointment.starts_at)}</strong>
                            <small>{statusLabels[appointment.status]}</small>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>
          </section>
        )}
        </>
      )}
      {view === "list" && (
        <div className={`panel ${styles.listPanel}`}>
          <div className={styles.listHeader}>
            <div>
              <p className="eyebrow">Vista general</p>
              <h2>{appointments.length} turnos registrados</h2>
              <p className={styles.listSubtitle}>Revisá fechas, clientes y estado de cada reserva.</p>
            </div>
            <span className={styles.listCount}>{appointments.length}</span>
          </div>
          {appointments.length === 0 ? (
            <p className="empty-state">
              No hay turnos registrados. Los horarios libres se muestran en la
              vista Semana.
            </p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Fecha y hora</th>
                    <th>Cliente</th>
                    <th>Servicio</th>
                    <th>Profesional</th>
                    <th>Precio</th>
                    <th>Estado</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {appointments.map((appointment) => (
                    <tr
                      className={`${styles.listRow} ${isPastAppointment(appointment) ? styles.pastAppointment : ""}`}
                      key={appointment.id}
                    >
                      <td className={styles.listDateCell}>
                        <strong>
                          {new Date(appointment.starts_at).toLocaleDateString(
                            "es-AR",
                            { weekday: "short", day: "numeric" },
                          )}
                        </strong>
                        <small>
                          {formatTime(appointment.starts_at)}
                        </small>
                      </td>
                      <td className={styles.listClientCell}>
                        <strong>{appointment.client?.name ?? "Cliente"}</strong>
                        <small>{appointment.client?.phone || appointment.client?.email || "Sin contacto"}</small>
                      </td>
                      <td>{appointment.service?.name ?? "Servicio"}</td>
                      <td>{professionalName(appointment.professional_id)}</td>
                      <td className={styles.listPriceCell}>{formatCurrency(appointment.price, currency)}</td>
                      <td className={styles.listStatusCell}>
                        <label className={`${styles.statusSelector} ${styles[statusSelectorClass(appointment.status)]}`}>
                          <span className={styles.statusDot} aria-hidden="true" />
                          <select
                            value={appointment.status === "completed" ? "confirmed" : appointment.status}
                            onChange={(event) =>
                              void changeStatus(
                                appointment.id,
                                event.target.value as Appointment["status"],
                              )
                            }
                            aria-label={`Estado del turno de ${appointment.client?.name ?? "cliente"}`}
                          >
                            <option value="pending">Pendiente</option>
                            <option value="confirmed">Confirmado</option>
                            <option value="cancelled">Cancelado</option>
                          </select>
                        </label>
                      </td>
                      <td className={styles.listActionsCell}>
                        <button
                          className={styles.listEditButton}
                          type="button"
                          onClick={() => openAppointmentEditor(appointment)}
                          title="Editar turno"
                        >
                          Editar
                        </button>
                        <button
                          className="icon-button"
                          type="button"
                          onClick={() => void handleDeleteAppointment(appointment)}
                          aria-label="Eliminar turno"
                          title="Eliminar turno"
                        >
                          Eliminar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      {view === "slots" && (
        <div className="panel slots-preview">
          <div className="panel-header">
            <div>
              <h2>Horarios disponibles</h2>
              <p className="panel-subtitle">
                Seleccioná una fecha para consultar sus horarios.
              </p>
            </div>
          </div>
          <div className="slot-date-picker">
            <input
              type="date"
              value={selectedDate}
              onChange={(event) => setSelectedDate(event.target.value)}
            />
            <div className="available-slots-list">
              {visibleTimeSlots
                .filter(
                  (slot) =>
                    isWithinBusinessHours(new Date(`${selectedDate}T12:00:00`), slot) &&
                    hasAvailableProfessional(new Date(`${selectedDate}T12:00:00`), slot) &&
                    !blockAt(new Date(`${selectedDate}T12:00:00`), slot),
                )
                .map((slot) => (
                  <button
                    className={`free-slot ${isPastSlot(new Date(`${selectedDate}T12:00:00`), slot) ? "past" : ""}`}
                    type="button"
                    disabled={isPastSlot(new Date(`${selectedDate}T12:00:00`), slot)}
                    key={slot}
                    onClick={() => openBooking(selectedDate, slot)}
                    title={`Reservar a las ${slot}`}
                  >
                    {slot} libre
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
