import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Bell, BellOff, Check, X } from "lucide-react";
import Swal from "sweetalert2";
import withReactContent from "sweetalert2-react-content";
import { getMyBusiness } from "../../services/businesses.service";
import {
  dismissAppointmentNotification,
  dismissAppointmentNotifications,
  getAppointments,
  updateAppointmentStatus,
} from "../../services/appointments.service";
import { createCashRegisterEntry } from "../../services/cash-register.service";
import { supabase } from "../../lib/supabase";
import type { Appointment } from "../../types";
import { formatCurrency, type CurrencyCode } from "../../lib/currency";
import styles from "./NotificationBell.module.css";

const ReactSwal = withReactContent(Swal);
const NOTIFICATION_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

function formatTime(value: string) {
  return new Date(value).toLocaleTimeString("es-AR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function localDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isRecentNotification(appointment: Appointment, now = Date.now()) {
  const createdAt = Date.parse(appointment.created_at);
  return Number.isFinite(createdAt) && now - createdAt <= NOTIFICATION_RETENTION_MS;
}

function readNotificationIdsStorageKey(businessId: string) {
  return `read-notification-ids-${businessId}`;
}

function loadReadNotificationIds(businessId: string) {
  try {
    const stored = window.localStorage.getItem(readNotificationIdsStorageKey(businessId));
    if (!stored) return new Set<string>();

    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed) || !parsed.every((id) => typeof id === "string")) {
      throw new Error("El formato de las notificaciones leídas no es válido.");
    }
    return new Set(parsed);
  } catch (error) {
    console.error("No se pudieron cargar las notificaciones leídas.", error);
    return new Set<string>();
  }
}

function saveReadNotificationIds(businessId: string, ids: Set<string>) {
  try {
    window.localStorage.setItem(
      readNotificationIdsStorageKey(businessId),
      JSON.stringify([...ids]),
    );
  } catch (error) {
    console.error("No se pudieron guardar las notificaciones leídas.", error);
  }
}

export default function NotificationBell() {
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [notifications, setNotifications] = useState<Appointment[]>([]);
  const [unreadIds, setUnreadIds] = useState<Set<string>>(new Set());
  const readIdsRef = useRef<Set<string>>(new Set());
  const [isOpen, setIsOpen] = useState(false);
  const [selectedNotification, setSelectedNotification] = useState<Appointment | null>(null);
  const [businessId, setBusinessId] = useState<string>("");
  const [currency, setCurrency] = useState<CurrencyCode>("ARS");
  const [isProcessing, setIsProcessing] = useState(false);
  const [panelPosition, setPanelPosition] = useState({ top: 0, right: 16 });

  useEffect(() => {
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let intervalId: number | null = null;

    const fetchPendingAppointments = async (bId: string) => {
      try {
        const appointments = await getAppointments(bId);
        if (cancelled) return;

        const updatedPending = appointments.filter(
          (appointment) =>
            appointment.status === "pending" &&
            !appointment.notification_dismissed_at &&
            isRecentNotification(appointment),
        );
        const pendingIds = new Set(updatedPending.map((item) => item.id));
        const retainedReadIds = new Set(
          [...readIdsRef.current].filter((id) => pendingIds.has(id)),
        );
        if (retainedReadIds.size !== readIdsRef.current.size) {
          readIdsRef.current = retainedReadIds;
          saveReadNotificationIds(bId, retainedReadIds);
        }

        setNotifications((prev) => {
          const prevIds = new Set(prev.map((item) => item.id));
          const newItems = updatedPending.filter((item) => !prevIds.has(item.id));
          if (newItems.length > 0) {
            setUnreadIds((unread) => {
              const next = new Set(unread);
              newItems.forEach((item) => {
                if (!readIdsRef.current.has(item.id)) next.add(item.id);
              });
              return next;
            });
          }
          return updatedPending;
        });
      } catch {
        // Ignore background fetch error
      }
    };

    void (async () => {
      const business = await getMyBusiness();
      if (!business || cancelled) return;

      setBusinessId(business.id);
      setCurrency(business.currency_code ?? "ARS");
      readIdsRef.current = loadReadNotificationIds(business.id);

      const initialAppointments = await getAppointments(business.id);
      if (cancelled) return;

      const initialPending = initialAppointments.filter(
        (appointment) =>
          appointment.status === "pending" &&
          !appointment.notification_dismissed_at &&
          isRecentNotification(appointment),
      );
      const pendingIds = new Set(initialPending.map((item) => item.id));
      readIdsRef.current = new Set(
        [...readIdsRef.current].filter((id) => pendingIds.has(id)),
      );
      saveReadNotificationIds(business.id, readIdsRef.current);
      setNotifications(initialPending);
      setUnreadIds(
        new Set(initialPending.filter((item) => !readIdsRef.current.has(item.id)).map((item) => item.id)),
      );

      // 5-second interval fallback
      intervalId = window.setInterval(() => {
        void fetchPendingAppointments(business.id);
      }, 5000);

      channel = supabase
        .channel(`global-notifications-${business.id}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "appointments",
            filter: `business_id=eq.${business.id}`,
          },
          () => {
            void fetchPendingAppointments(business.id);
          },
        )
        .subscribe();
    })().catch(() => undefined);

    return () => {
      cancelled = true;
      if (intervalId) window.clearInterval(intervalId);
      if (channel) void supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    if (selectedNotification) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [selectedNotification]);

  useEffect(() => {
    if (!isOpen) return;

    const updatePanelPosition = () => {
      const buttonRect = buttonRef.current?.getBoundingClientRect();
      if (!buttonRect) return;
      const panelHeight = panelRef.current?.getBoundingClientRect().height ?? 0;
      const belowButton = buttonRect.bottom + 10;
      const top =
        belowButton + panelHeight <= window.innerHeight - 16
          ? belowButton
          : Math.max(16, buttonRect.top - panelHeight - 10);
      setPanelPosition({
        top,
        right: Math.max(16, window.innerWidth - buttonRect.right),
      });
    };

    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (target instanceof Element && target.closest(".swal2-container")) return;
      if (
        containerRef.current?.contains(target) ||
        panelRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
    };

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false);
    };

    updatePanelPosition();
    window.addEventListener("resize", updatePanelPosition);
    window.addEventListener("scroll", updatePanelPosition, true);
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    document.addEventListener("keydown", closeOnEscape);

    return () => {
      window.removeEventListener("resize", updatePanelPosition);
      window.removeEventListener("scroll", updatePanelPosition, true);
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isOpen]);

  async function clearNotifications() {
    if (!businessId || notifications.length === 0 || isProcessing) return;

    const dismissedIds = new Set(notifications.map((notification) => notification.id));
    setIsProcessing(true);
    try {
      await dismissAppointmentNotifications([...dismissedIds]);

      const remainingReadIds = new Set(
        [...readIdsRef.current].filter((id) => !dismissedIds.has(id)),
      );
      readIdsRef.current = remainingReadIds;
      saveReadNotificationIds(businessId, remainingReadIds);
      setNotifications((current) => current.filter((item) => !dismissedIds.has(item.id)));
      setUnreadIds((current) => new Set([...current].filter((id) => !dismissedIds.has(id))));

      void ReactSwal.fire({
        title: "Notificaciones quitadas",
        text: "Se vació la lista; los turnos siguen guardados.",
        icon: "success",
        timer: 2000,
        showConfirmButton: false,
      });
    } catch (err) {
      void ReactSwal.fire({
        title: "Error",
        text: err instanceof Error ? err.message : "No se pudieron quitar las notificaciones.",
        icon: "error",
      });
    } finally {
      setIsProcessing(false);
    }
  }

  function openNotification(notification: Appointment) {
    const nextReadIds = new Set(readIdsRef.current);
    nextReadIds.add(notification.id);
    readIdsRef.current = nextReadIds;
    if (businessId) saveReadNotificationIds(businessId, nextReadIds);

    setUnreadIds((current) => {
      if (!current.has(notification.id)) return current;
      const next = new Set(current);
      next.delete(notification.id);
      return next;
    });
    setSelectedNotification(notification);
    setIsOpen(false);
  }

  async function handleConfirmAppointment(appointment: Appointment, event?: React.MouseEvent) {
    if (event) event.stopPropagation();
    if (!businessId || isProcessing) return;

    setIsProcessing(true);
    try {
      await updateAppointmentStatus(appointment.id, "confirmed");

      const amount = appointment.price || appointment.service?.price || 0;
      const dateStr = localDateKey(new Date());
      const serviceName = appointment.service?.name || "Servicio";
      const clientName = appointment.client?.name || "Cliente";

      if (amount >= 0) {
        await createCashRegisterEntry({
          businessId,
          date: dateStr,
          description: `Turno: ${serviceName} - ${clientName}`,
          amount: amount > 0 ? amount : 0,
          paymentMethod: "cash",
          clientName: appointment.client?.name ?? null,
          clientEmail: appointment.client?.email ?? null,
          notes: appointment.notes ? `Notas: ${appointment.notes}` : "Turno confirmado desde notificaciones",
        }).catch(() => undefined);
      }

      setNotifications((current) => current.filter((item) => item.id !== appointment.id));
      setUnreadIds((current) => {
        const next = new Set(current);
        next.delete(appointment.id);
        return next;
      });

      if (selectedNotification?.id === appointment.id) {
        setSelectedNotification(null);
      }

      void ReactSwal.fire({
        title: "¡Turno confirmado!",
        text: amount > 0
          ? `El turno fue confirmado y se registró el ingreso de ${formatCurrency(amount, currency)} en la caja.`
          : "El turno fue confirmado correctamente.",
        icon: "success",
        timer: 2500,
        showConfirmButton: false,
      });
    } catch (err) {
      void ReactSwal.fire({
        title: "Error",
        text: err instanceof Error ? err.message : "No se pudo confirmar el turno.",
        icon: "error",
      });
    } finally {
      setIsProcessing(false);
    }
  }

  async function handleDismissNotification(appointment: Appointment, event?: React.MouseEvent) {
    if (event) event.stopPropagation();
    if (isProcessing) return;

    const confirmation = await ReactSwal.fire({
      title: "¿Quitar notificación?",
      text: `La notificación de ${appointment.client?.name ?? "este cliente"} dejará de mostrarse para todos en el negocio. El turno se conservará.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Sí, quitar",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#285273",
      reverseButtons: true,
      focusCancel: true,
    });

    if (!confirmation.isConfirmed) return;

    setIsProcessing(true);
    try {
      await dismissAppointmentNotification(appointment.id);

      setNotifications((current) => current.filter((item) => item.id !== appointment.id));
      setUnreadIds((current) => {
        const next = new Set(current);
        next.delete(appointment.id);
        return next;
      });

      if (selectedNotification?.id === appointment.id) {
        setSelectedNotification(null);
      }

      void ReactSwal.fire({
        title: "Notificación quitada",
        text: "Se quitó la notificación para todos; el turno sigue guardado.",
        icon: "success",
        timer: 2000,
        showConfirmButton: false,
      });
    } catch (err) {
      void ReactSwal.fire({
        title: "Error",
        text: err instanceof Error ? err.message : "No se pudo quitar la notificación.",
        icon: "error",
      });
    } finally {
      setIsProcessing(false);
    }
  }

  return (
    <div className={styles.container} ref={containerRef}>
      <button
        className={styles.button}
        ref={buttonRef}
        type="button"
        onClick={() => setIsOpen((current) => !current)}
        aria-label={unreadIds.size > 0 ? `${unreadIds.size} noficiaciones sin leer` : "Notificaciones"}
        aria-expanded={isOpen}
        title="Notificaciones"
      >
        <Bell size={19} />
        {unreadIds.size > 0 && <span className={styles.count}>{unreadIds.size}</span>}
      </button>

      {isOpen && (
        createPortal(
        <div
          className={styles.panel}
          ref={panelRef}
          role="status"
          style={{ top: panelPosition.top, right: panelPosition.right }}
        >
          <div className={styles.panelHeader}>
            <strong>Nuevos turnos</strong>
            {notifications.length > 0 && (
              <button type="button" onClick={() => void clearNotifications()} disabled={isProcessing}>
                Vaciar notificaciones
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <p className={styles.empty}>No hay turnos pendientes.</p>
          ) : (
            notifications.map((appointment) => (
              <div
                className={styles.item}
                key={appointment.id}
                data-unread={unreadIds.has(appointment.id)}
              >
                <button
                  className={styles.itemInfo}
                  type="button"
                  onClick={() => openNotification(appointment)}
                >
                  <strong>{appointment.client?.name ?? "Cliente"}</strong>
                  <span>
                    {new Date(appointment.starts_at).toLocaleDateString("es-AR", {
                      day: "numeric",
                      month: "short",
                    })} · {formatTime(appointment.starts_at)}
                  </span>
                  <small>{appointment.service?.name ?? "Nuevo turno"}</small>
                  {(appointment.price || appointment.service?.price) ? (
                    <small className={styles.itemPrice}>
                      {formatCurrency(appointment.price || appointment.service?.price || 0, currency)}
                    </small>
                  ) : null}
                </button>

                <div className={styles.itemActions}>
                  <button
                    type="button"
                    className={styles.confirmBtn}
                    title="Confirmar y registrar en caja"
                    onClick={(e) => void handleConfirmAppointment(appointment, e)}
                    disabled={isProcessing}
                  >
                    <Check size={14} /> Confirmar
                  </button>
                  <button
                    type="button"
                    className={styles.dismissBtn}
                    title="Quitar notificación para todos"
                    onClick={(e) => void handleDismissNotification(appointment, e)}
                    disabled={isProcessing}
                  >
                    <BellOff size={14} /> Quitar
                  </button>
                </div>
              </div>
            ))
          )}
        </div>,
        document.body,
        )
      )}

      {selectedNotification && (
        createPortal(
          <div
            className={styles.backdrop}
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setSelectedNotification(null);
            }}
          >
            <section
              className={styles.details}
              role="dialog"
              aria-modal="true"
              aria-labelledby="notification-details-title"
            >
              <div className={styles.detailsHeader}>
                <div>
                  <p>Solicitud recibida</p>
                  <h2 id="notification-details-title">Detalle del turno</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedNotification(null)}
                  aria-label="Cerrar detalle"
                >
                  <X size={18} />
                </button>
              </div>
              <div className={styles.date}>
                <strong>
                  {new Date(selectedNotification.starts_at).toLocaleDateString("es-AR", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                  })}
                </strong>
                <span>{formatTime(selectedNotification.starts_at)} hs</span>
              </div>
              <dl className={styles.detailsGrid}>
                <div>
                  <dt>Cliente</dt>
                  <dd>{selectedNotification.client?.name ?? "Sin nombre"}</dd>
                </div>
                <div>
                  <dt>Teléfono</dt>
                  <dd>{selectedNotification.client?.phone || "No informado"}</dd>
                </div>
                <div>
                  <dt>Correo</dt>
                  <dd>{selectedNotification.client?.email || "No informado"}</dd>
                </div>
                <div>
                  <dt>Servicio solicitado</dt>
                  <dd>{selectedNotification.service?.name ?? "No informado"}</dd>
                </div>
                <div>
                  <dt>Monto / Precio</dt>
                  <dd className={styles.itemPrice}>
                    {formatCurrency(
                      selectedNotification.price || selectedNotification.service?.price || 0,
                      currency,
                    )}
                  </dd>
                </div>
                <div className={styles.wide}>
                  <dt>Notas</dt>
                  <dd>{selectedNotification.notes || "Sin detalles adicionales"}</dd>
                </div>
              </dl>
              <div className={styles.modalActions}>
                <button
                  type="button"
                  className={styles.dismissModalBtn}
                  onClick={(e) => void handleDismissNotification(selectedNotification, e)}
                  disabled={isProcessing}
                >
                  <BellOff size={16} /> Quitar notificación
                </button>
                <button
                  type="button"
                  className={styles.confirmModalBtn}
                  onClick={(e) => void handleConfirmAppointment(selectedNotification, e)}
                  disabled={isProcessing}
                >
                  <Check size={16} /> Confirmar y registrar en caja
                </button>
              </div>
            </section>
          </div>,
          document.body,
        )
      )}
    </div>
  );
}
