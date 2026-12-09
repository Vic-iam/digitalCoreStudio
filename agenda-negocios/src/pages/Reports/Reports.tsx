import { useEffect, useMemo, useState } from "react";
import {
  Banknote,
  CircleDollarSign,
  Download,
  Pencil,
  Save,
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
import {
  getCashRegisterEntriesBetween,
  saveCashRegisterEntryPaymentSplits,
} from "../../services/cash-register.service";
import type { CashRegisterEntry, PaymentMethod } from "../../types";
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
  const [entries, setEntries] = useState<CashRegisterEntry[]>([]);
  const [currency, setCurrency] = useState<CurrencyCode>("ARS");
  const [error, setError] = useState("");
  const [isLoadingEntries, setIsLoadingEntries] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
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
    let isCurrentRequest = true;
    void (async () => {
      setIsLoadingEntries(true);
      setEntries([]);
      try {
        setError("");
        const business = await getMyBusiness();
        if (!business) {
          if (isCurrentRequest) setEntries([]);
          return;
        }
        if (isCurrentRequest) setCurrency(business.currency_code ?? "ARS");
        const cashEntries = await getCashRegisterEntriesBetween(
          business.id,
          from,
          to,
        );
        if (isCurrentRequest) setEntries(cashEntries);
      } catch (loadError) {
        if (isCurrentRequest) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "No se pudo cargar el reporte",
          );
        }
      } finally {
        if (isCurrentRequest) setIsLoadingEntries(false);
      }
    })();
    return () => {
      isCurrentRequest = false;
    };
  }, [from, to, invalidDateRange]);

  const metrics = useMemo(() => {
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
    return {
      totalIncome,
      paymentTotals,
    };
  }, [entries]);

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

  async function exportSales() {
    setIsExporting(true);
    try {
      const [{ jsPDF }, { default: autoTable }] = await Promise.all([
        import("jspdf"),
        import("jspdf-autotable"),
      ]);
      const document = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
      const pageWidth = document.internal.pageSize.getWidth();
      const margin = 14;
      const cardGap = 6;
      const cardWidth = (pageWidth - margin * 2 - cardGap * 3) / 4;
      const cardY = 38;
      const cardHeight = 24;
      const periodFrom = new Date(`${from}T12:00:00`).toLocaleDateString("es-AR");
      const periodTo = new Date(`${to}T12:00:00`).toLocaleDateString("es-AR");
      const summaryCards = [
        { label: "Monto total", amount: metrics.totalIncome },
        { label: "Efectivo", amount: metrics.paymentTotals.cash },
        { label: "Transferencia", amount: metrics.paymentTotals.transfer },
        { label: "Tarjeta", amount: metrics.paymentTotals.card },
      ];

      document.setFont("helvetica", "bold");
      document.setFontSize(18);
      document.setTextColor(23, 50, 77);
      document.text("Reporte de ventas", margin, 18);
      document.setFont("helvetica", "normal");
      document.setFontSize(10);
      document.setTextColor(100, 116, 139);
      document.text(
        `Período: ${periodFrom} al ${periodTo} | ${entries.length} ventas registradas`,
        margin,
        26,
      );

      summaryCards.forEach((card, index) => {
        const x = margin + index * (cardWidth + cardGap);
        document.setDrawColor(220, 230, 238);
        document.setFillColor(245, 248, 250);
        document.roundedRect(x, cardY, cardWidth, cardHeight, 2, 2, "FD");
        document.setFont("helvetica", "normal");
        document.setFontSize(9);
        document.setTextColor(100, 116, 139);
        document.text(card.label, x + 4, cardY + 8);
        document.setFont("helvetica", "bold");
        document.setFontSize(11);
        document.setTextColor(23, 50, 77);
        document.text(formatCurrency(card.amount, currency), x + 4, cardY + 18, {
          maxWidth: cardWidth - 8,
        });
      });

      if (entries.length === 0) {
        document.setFont("helvetica", "normal");
        document.setFontSize(10);
        document.setTextColor(100, 116, 139);
        document.text("No hay ventas registradas en este período.", margin, 74);
      } else {
        const rows = entries.map((entry) => {
          const paymentAmounts: Record<PaymentMethod, number> = {
            cash: 0,
            transfer: 0,
            card: 0,
          };
          const payments = entry.payment_splits?.length
            ? entry.payment_splits
            : [{ payment_method: entry.payment_method, amount: entry.amount }];
          payments.forEach((payment) => {
            paymentAmounts[payment.payment_method] += payment.amount;
          });
          const itemType =
            entry.item_type === "product"
              ? "Producto"
              : entry.item_type === "service"
                ? "Servicio"
                : entry.item_type === "mixed"
                  ? "Mixta"
                  : "Sin clasificar";
          return [
            new Date(`${entry.entry_date}T12:00:00`).toLocaleDateString("es-AR"),
            entry.description,
            itemType,
            entry.client_name ?? "-",
            formatCurrency(paymentAmounts.cash, currency),
            formatCurrency(paymentAmounts.transfer, currency),
            formatCurrency(paymentAmounts.card, currency),
            formatCurrency(entry.amount, currency),
          ];
        });

        autoTable(document, {
          startY: 70,
          margin: { left: margin, right: margin },
          head: [[
            "Fecha",
            "Venta",
            "Tipo",
            "Cliente",
            "Efectivo",
            "Transferencia",
            "Tarjeta",
            "Total",
          ]],
          body: rows,
          theme: "grid",
          styles: {
            font: "helvetica",
            fontSize: 8,
            cellPadding: 2.5,
            overflow: "linebreak",
            textColor: [51, 65, 85],
          },
          headStyles: {
            fillColor: [40, 82, 115],
            textColor: [255, 255, 255],
            fontStyle: "bold",
          },
          alternateRowStyles: { fillColor: [245, 248, 250] },
          columnStyles: {
            0: { cellWidth: 24 },
            1: { cellWidth: 48 },
            2: { cellWidth: 22 },
            3: { cellWidth: 42 },
            4: { cellWidth: 31, halign: "right" },
            5: { cellWidth: 36, halign: "right" },
            6: { cellWidth: 30, halign: "right" },
            7: { cellWidth: 34, halign: "right", fontStyle: "bold" },
          },
        });
      }

      document.save(`ventas-${from}-${to}.pdf`);
      setError("");
    } catch (exportError) {
      setError(
        exportError instanceof Error
          ? exportError.message
          : "No se pudo generar el PDF de ventas.",
      );
    } finally {
      setIsExporting(false);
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
        <div className={styles.exportControls}>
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
          <button
            type="button"
            className={styles.exportButton}
            disabled={invalidDateRange || isLoadingEntries || isExporting}
            onClick={() => void exportSales()}
          >
            <Download size={17} />
            {isExporting ? "Generando PDF..." : "Exportar PDF"}
          </button>
        </div>
      </header>
      {(invalidDateRange || error) && (
        <p className="error-message">
          {invalidDateRange
            ? "La fecha de inicio debe ser anterior a la fecha final."
            : error}
        </p>
      )}
      <div className={styles.incomeSummary}>
        <div className={styles.incomeSummaryInfo}>
          <span className={styles.incomeSummaryIcon}>
            <CircleDollarSign size={22} />
          </span>
          <div>
            <div className={styles.incomeSummaryLabel}>Ingresos registrados</div>
            <div className={styles.incomeSummaryNote}>
              Total de movimientos en el período seleccionado
            </div>
          </div>
        </div>
        <strong className={styles.incomeSummaryValue}>
          {formatCurrency(metrics.totalIncome, currency)}
        </strong>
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
    </section>
  );
}
