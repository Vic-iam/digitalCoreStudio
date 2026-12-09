import { useEffect, useMemo, useState } from "react";
import {
  Banknote,
  CalendarCheck,
  CircleDollarSign,
  Clock3,
  Pencil,
  Save,
  UsersRound,
  X,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { getMyBusiness } from "../../services/businesses.service";
import { getAppointments } from "../../services/appointments.service";
import {
  getCashRegisterEntriesBetween,
  saveCashRegisterEntryPaymentSplits,
} from "../../services/cash-register.service";
import type {
  Appointment,
  CashRegisterEntry,
  PaymentMethod,
} from "../../types";
import styles from "./Style/Reports.module.css";
import { formatCurrency, type CurrencyCode } from "../../lib/currency";

const paymentLabels: Record<PaymentMethod, string> = {
  cash: "Efectivo",
  transfer: "Transferencia",
  card: "Tarjeta",
};

const today = new Date();
const initialTo = today.toISOString().slice(0, 10);
const initialFrom = new Date(today.getTime() - 6 * 24 * 60 * 60 * 1000)
  .toISOString()
  .slice(0, 10);

function formatDate(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "short",
  });
}

export default function Reports() {
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [entries, setEntries] = useState<CashRegisterEntry[]>([]);
  const [currency, setCurrency] = useState<CurrencyCode>("ARS");
  const [error, setError] = useState("");
  const [paymentEditMode, setPaymentEditMode] = useState(false);
  const [editingPaymentEntryId, setEditingPaymentEntryId] = useState<string | null>(null);
  const [paymentDraft, setPaymentDraft] = useState<Record<PaymentMethod, string>>({
    cash: "",
    transfer: "",
    card: "",
  });
  const [isSavingPaymentSplit, setIsSavingPaymentSplit] = useState(false);
  const invalidDateRange = from > to;

  useEffect(() => {
    if (invalidDateRange) return;
    void (async () => {
      try {
        setError("");
        const business = await getMyBusiness();
        if (!business) return;
        setCurrency(business.currency_code ?? "ARS");
        const start = new Date(`${from}T00:00:00`);
        const end = new Date(`${to}T00:00:00`);
        end.setDate(end.getDate() + 1);
        const [appointmentList, cashEntries] = await Promise.all([
          getAppointments(business.id, start.toISOString(), end.toISOString()),
          getCashRegisterEntriesBetween(business.id, from, to),
        ]);
        setAppointments(appointmentList);
        setEntries(cashEntries);
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "No se pudo cargar el reporte",
        );
      }
    })();
  }, [from, to, invalidDateRange]);

  const metrics = useMemo(() => {
    const completed = appointments.filter(
      (appointment) => appointment.status === "completed",
    );
    const cancelled = appointments.filter(
      (appointment) => appointment.status === "cancelled",
    );
    const totalIncome = entries.reduce((sum, entry) => sum + entry.amount, 0);
    const paymentTotals = entries.reduce<Record<PaymentMethod, number>>(
      (result, entry) => {
        const payments = entry.payment_splits?.length
          ? entry.payment_splits
          : [{ payment_method: entry.payment_method, amount: entry.amount }];
        payments.forEach((payment) => {
          result[payment.payment_method] += payment.amount;
        });
        return result;
      },
      { cash: 0, transfer: 0, card: 0 },
    );
    const clientNames = new Set(
      appointments
        .map((appointment) => appointment.client?.name)
        .filter(Boolean),
    );
    return {
      completed,
      cancelled,
      totalIncome,
      paymentTotals,
      clientCount: clientNames.size,
    };
  }, [appointments, entries]);

  const topServices = useMemo(() => {
    const services = new Map<string, { count: number; income: number }>();
    metrics.completed.forEach((appointment) => {
      const name = appointment.service?.name ?? "Servicio sin nombre";
      const current = services.get(name) ?? { count: 0, income: 0 };
      current.count += 1;
      current.income += appointment.price;
      services.set(name, current);
    });
    return [...services.entries()]
      .sort((first, second) => second[1].count - first[1].count)
      .slice(0, 5);
  }, [metrics.completed]);

  const dailyIncome = useMemo(() => {
    const incomeByDate = new Map<string, number>();
    entries.forEach((entry) =>
      incomeByDate.set(
        entry.entry_date,
        (incomeByDate.get(entry.entry_date) ?? 0) + entry.amount,
      ),
    );
    return [...incomeByDate.entries()]
      .sort((first, second) => first[0].localeCompare(second[0]))
      .slice(-7);
  }, [entries]);

  function startPaymentSplitEdit(entry: CashRegisterEntry) {
    const existingPayments = entry.payment_splits?.length
      ? entry.payment_splits
      : [{ payment_method: entry.payment_method, amount: entry.amount }];
    const draft: Record<PaymentMethod, string> = {
      cash: "",
      transfer: "",
      card: "",
    };
    existingPayments.forEach((payment) => {
      draft[payment.payment_method] = String(payment.amount);
    });
    setPaymentDraft(draft);
    setEditingPaymentEntryId(entry.id);
  }

  async function savePaymentSplit(entry: CashRegisterEntry) {
    const amounts = (Object.keys(paymentLabels) as PaymentMethod[]).map((method) => ({
      payment_method: method,
      amount: Number(paymentDraft[method]),
    }));
    const payments = amounts.filter((payment) => payment.amount > 0);
    const totalCents = payments.reduce(
      (sum, payment) => sum + Math.round(payment.amount * 100),
      0,
    );
    const entryCents = Math.round(entry.amount * 100);
    if (
      amounts.some((payment) =>
        !Number.isFinite(payment.amount) ||
        payment.amount < 0 ||
        payment.amount > entry.amount ||
        Math.abs(Math.round(payment.amount * 100) / 100 - payment.amount) > 1e-8
      ) ||
      payments.length === 0 ||
      totalCents !== entryCents
    ) {
      setError(
        `Los importes deben sumar exactamente ${formatCurrency(entry.amount, currency)} y cada medio debe estar entre $0 y el total.`,
      );
      return;
    }

    try {
      setError("");
      setIsSavingPaymentSplit(true);
      const savedPayments = await saveCashRegisterEntryPaymentSplits(
        entry.id,
        payments,
      );
      setEntries((current) =>
        current.map((item) =>
          item.id === entry.id
            ? { ...item, payment_splits: savedPayments }
            : item,
        ),
      );
      setEditingPaymentEntryId(null);
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "No se pudo guardar la distribución de pagos.",
      );
    } finally {
      setIsSavingPaymentSplit(false);
    }
  }
  const chartData = dailyIncome.map(([date, amount]) => ({
    date: formatDate(date),
    amount,
  }));

  return (
    <section className={styles.page}>
      <header className="page-header reports-header">
        <div>
          <p className="eyebrow">Análisis de actividad</p>
          <h1>Métricas y reportes</h1>
          <p>
            Entendé el rendimiento de tu negocio con datos del período elegido.
          </p>
        </div>
        <div className="date-range">
          <label className="date-picker">
            Desde
            <input
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            />
          </label>
          <span> a </span>
          <label className="date-picker">
            Hasta
            <input
              type="date"
              value={to}
              onChange={(event) => setTo(event.target.value)}
            />
          </label>
        </div>
      </header>
      {(invalidDateRange || error) && (
        <p className="error-message">
          {invalidDateRange
            ? "La fecha de inicio debe ser anterior a la fecha final."
            : error}
        </p>
      )}
      <div className="stats-grid report-stats">
        <div className="stat-card">
          <CircleDollarSign size={20} color="#4f8c67" />
          <div className="stat-label">Ingresos registrados</div>
          <div className="stat-value">{formatCurrency(metrics.totalIncome, currency)}</div>
          <div className="stat-note">Según caja diaria</div>
        </div>
        <div className="stat-card">
          <CalendarCheck size={20} color="#4f8c67" />
          <div className="stat-label">Turnos completados</div>
          <div className="stat-value">{metrics.completed.length}</div>
          <div className="stat-note">De {appointments.length} turnos</div>
        </div>
        <div className="stat-card">
          <UsersRound size={20} color="#4f8c67" />
          <div className="stat-label">Clientes atendidos</div>
          <div className="stat-value">{metrics.clientCount}</div>
          <div className="stat-note">Clientes únicos</div>
        </div>
        <div className="stat-card">
          <Clock3 size={20} color="#4f8c67" />
          <div className="stat-label">Cancelaciones</div>
          <div className="stat-value">{metrics.cancelled.length}</div>
          <div className="stat-note">En el período</div>
        </div>
      </div>
      <div className="report-grid">
        <div className="panel report-chart-panel">
          <div className="panel-header">
            <div>
              <h2>Ingresos por día</h2>
              <p className="panel-subtitle">Movimientos registrados en caja</p>
            </div>
            <Banknote size={20} color="#39714d" />
          </div>
          {dailyIncome.length === 0 ? (
            <p className="empty-state">
              No hay ingresos registrados en este período.
            </p>
          ) : (
            <div className={styles.chartWrap}>
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={chartData} margin={{ top: 12, right: 8, left: 8, bottom: 4 }}>
                  <CartesianGrid stroke="#e5edf4" vertical={false} />
                  <XAxis
                    dataKey="date"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "#728078", fontSize: 11 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    width={58}
                    tick={{ fill: "#728078", fontSize: 11 }}
                    tickFormatter={(value) => formatCurrency(Number(value), currency)}
                  />
                  <Tooltip
                    cursor={{ fill: "#edf4fb" }}
                    formatter={(value) => [formatCurrency(Number(value), currency), "Ingresos"]}
                    contentStyle={{
                      border: "1px solid #d7e3ef",
                      borderRadius: 8,
                      boxShadow: "0 8px 20px #17324d18",
                    }}
                  />
                  <Bar dataKey="amount" fill="#39714d" radius={[5, 5, 0, 0]} maxBarSize={42} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
        <div className="panel">
          <div className="panel-header">
            <div>
              <h2>Medios de pago</h2>
              <p className="panel-subtitle">Distribución de ingresos</p>
            </div>
          </div>
          <div className="payment-report-list">
            {(Object.keys(paymentLabels) as PaymentMethod[]).map((method) => (
              <div className="payment-report-row" key={method}>
                <span>{paymentLabels[method]}</span>
                      <strong>{formatCurrency(metrics.paymentTotals[method], currency)}</strong>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className={`panel ${styles.incomePanel}`}>
        <div className="panel-header">
          <div>
            <h2>Ingresos y medios de pago</h2>
            <p className="panel-subtitle">
              Distribuí cada ingreso sin modificar su total.
            </p>
          </div>
          <label className={styles.editToggle}>
            <input
              type="checkbox"
              checked={paymentEditMode}
              disabled={isSavingPaymentSplit}
              onChange={(event) => {
                setPaymentEditMode(event.target.checked);
                setEditingPaymentEntryId(null);
                setError("");
              }}
            />
            <span>Habilitar edición</span>
          </label>
        </div>
        {entries.length === 0 ? (
          <p className="empty-state">No hay ingresos registrados en este período.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Ingreso</th>
                  <th>Total</th>
                  <th>Medios de pago</th>
                  {paymentEditMode && <th>Editar</th>}
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => {
                  const payments = entry.payment_splits?.length
                    ? entry.payment_splits
                    : [{ payment_method: entry.payment_method, amount: entry.amount }];
                  const isEditing = editingPaymentEntryId === entry.id;
                  return (
                    <tr key={entry.id}>
                      <td>{formatDate(entry.entry_date)}</td>
                      <td>
                        <strong>{entry.description}</strong>
                        {entry.client_name && <small className={styles.entryClient}>{entry.client_name}</small>}
                      </td>
                      <td><strong>{formatCurrency(entry.amount, currency)}</strong></td>
                      <td>
                        {isEditing ? (
                          <div className={styles.paymentEditor}>
                            {(Object.keys(paymentLabels) as PaymentMethod[]).map((method) => (
                              <label key={method}>
                                <span>{paymentLabels[method]}</span>
                                <input
                                  type="number"
                                  min="0"
                                  max={entry.amount}
                                  step="0.01"
                                  value={paymentDraft[method]}
                                  aria-label={`${paymentLabels[method]} para ${entry.description}`}
                                  onChange={(event) =>
                                    setPaymentDraft((current) => ({
                                      ...current,
                                      [method]: event.target.value,
                                    }))
                                  }
                                />
                              </label>
                            ))}
                            <small>
                              El reparto debe sumar {formatCurrency(entry.amount, currency)}.
                            </small>
                          </div>
                        ) : (
                          <div className={styles.paymentSummary}>
                            {payments.map((payment) => (
                              <span key={payment.payment_method}>
                                {paymentLabels[payment.payment_method]}: {formatCurrency(payment.amount, currency)}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      {paymentEditMode && (
                        <td>
                          <div className={styles.editActions}>
                            {isEditing ? (
                              <>
                                <button
                                  type="button"
                                  className="icon-button"
                                  aria-label="Guardar distribución"
                                  title="Guardar distribución"
                                  disabled={isSavingPaymentSplit}
                                  onClick={() => void savePaymentSplit(entry)}
                                >
                                  <Save size={16} />
                                </button>
                                <button
                                  type="button"
                                  className="icon-button"
                                  aria-label="Cancelar edición"
                                  title="Cancelar edición"
                                  disabled={isSavingPaymentSplit}
                                  onClick={() => setEditingPaymentEntryId(null)}
                                >
                                  <X size={16} />
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                className="icon-button"
                                aria-label={`Editar medios de pago de ${entry.description}`}
                                title="Editar medios de pago"
                                onClick={() => startPaymentSplitEdit(entry)}
                              >
                                <Pencil size={16} />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <div className="panel report-services-panel">
        <div className="panel-header">
          <div>
            <h2>Servicios con mejor rendimiento</h2>
            <p className="panel-subtitle">Turnos completados por servicio</p>
          </div>
        </div>
        {topServices.length === 0 ? (
          <p className="empty-state">
            No hay turnos completados en este período.
          </p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Servicio</th>
                  <th>Turnos</th>
                  <th>Ingresos asociados</th>
                </tr>
              </thead>
              <tbody>
                {topServices.map(([name, result]) => (
                  <tr key={name}>
                    <td>
                      <strong>{name}</strong>
                    </td>
                    <td>{result.count}</td>
                    <td>
                      <strong>{formatCurrency(result.income, currency)}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
