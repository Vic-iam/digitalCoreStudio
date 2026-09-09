import { useEffect, useState } from "react";
import { Bell, X } from "lucide-react";
import { getMyBusiness } from "../../services/businesses.service";
import { getAppointments } from "../../services/appointments.service";
import { supabase } from "../../lib/supabase";
import type { Appointment } from "../../types";
import styles from "./NotificationBell.module.css";

function formatTime(value: string) {
  return new Date(value).toLocaleTimeString("es-AR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function NotificationBell() {
  const [notifications, setNotifications] = useState<Appointment[]>([]);
  const [unreadIds, setUnreadIds] = useState<Set<string>>(new Set());
  const [isOpen, setIsOpen] = useState(false);
  const [selectedNotification, setSelectedNotification] = useState<Appointment | null>(null);

  useEffect(() => {
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    void (async () => {
      const business = await getMyBusiness();
      if (!business || cancelled) return;
      const appointments = await getAppointments(business.id);
      if (cancelled) return;
      const knownIds = new Set(appointments.map((appointment) => appointment.id));

      channel = supabase
        .channel(`global-notifications-${business.id}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "appointments",
            filter: `business_id=eq.${business.id}`,
          },
          async (payload) => {
            const appointmentId = String(payload.new.id);
            if (knownIds.has(appointmentId)) return;
            const refreshedAppointments = await getAppointments(business.id);
            const newAppointment = refreshedAppointments.find(
              (appointment) => appointment.id === appointmentId,
            );
            refreshedAppointments.forEach((appointment) => knownIds.add(appointment.id));
            if (newAppointment) {
              setNotifications((current) => [newAppointment, ...current].slice(0, 10));
              setUnreadIds((current) => {
                const next = new Set(current);
                next.add(newAppointment.id);
                return next;
              });
            }
          },
        )
        .subscribe();
    })().catch(() => undefined);

    return () => {
      cancelled = true;
      if (channel) void supabase.removeChannel(channel);
    };
  }, []);

  function clearNotifications() {
    setNotifications([]);
    setUnreadIds(new Set());
  }

  function openNotification(notification: Appointment) {
    setUnreadIds((current) => {
      if (!current.has(notification.id)) return current;
      const next = new Set(current);
      next.delete(notification.id);
      return next;
    });
    setSelectedNotification(notification);
    setIsOpen(false);
  }

  return (
    <div className={styles.container}>
      <button
        className={styles.button}
        type="button"
        onClick={() => setIsOpen((current) => !current)}
        aria-label={unreadIds.size > 0 ? `${unreadIds.size} notificaciones sin leer` : "Notificaciones"}
        aria-expanded={isOpen}
        title="Notificaciones"
      >
        <Bell size={19} />
        {unreadIds.size > 0 && <span className={styles.count}>{unreadIds.size}</span>}
      </button>
      {isOpen && (
        <div className={styles.panel} role="status">
          <div className={styles.panelHeader}>
            <strong>Nuevos turnos</strong>
            {notifications.length > 0 && (
              <button type="button" onClick={clearNotifications}>Vaciar notificaciones</button>
            )}
          </div>
          {notifications.length === 0 ? (
            <p className={styles.empty}>No hay novedades.</p>
          ) : (
            notifications.map((appointment) => (
              <button
                className={styles.item}
                type="button"
                key={appointment.id}
                data-unread={unreadIds.has(appointment.id)}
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
              </button>
            ))
          )}
        </div>
      )}
      {selectedNotification && (
        <div className={styles.backdrop} role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setSelectedNotification(null);
        }}>
          <section className={styles.details} role="dialog" aria-modal="true" aria-labelledby="notification-details-title">
            <div className={styles.detailsHeader}>
              <div>
                <p>Solicitud recibida</p>
                <h2 id="notification-details-title">Detalle del turno</h2>
              </div>
              <button type="button" onClick={() => setSelectedNotification(null)} aria-label="Cerrar detalle">
                <X size={18} />
              </button>
            </div>
            <div className={styles.date}>
              <strong>{new Date(selectedNotification.starts_at).toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" })}</strong>
              <span>{formatTime(selectedNotification.starts_at)} hs</span>
            </div>
            <dl className={styles.detailsGrid}>
              <div><dt>Cliente</dt><dd>{selectedNotification.client?.name ?? "Sin nombre"}</dd></div>
              <div><dt>Teléfono</dt><dd>{selectedNotification.client?.phone || "No informado"}</dd></div>
              <div><dt>Correo</dt><dd>{selectedNotification.client?.email || "No informado"}</dd></div>
              <div><dt>Servicio solicitado</dt><dd>{selectedNotification.service?.name ?? "No informado"}</dd></div>
              <div className={styles.wide}><dt>Notas</dt><dd>{selectedNotification.notes || "Sin detalles adicionales"}</dd></div>
            </dl>
          </section>
        </div>
      )}
    </div>
  );
}
