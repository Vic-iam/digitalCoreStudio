import { useEffect, useState, type FormEvent } from "react";
import {
  Banknote,
  Check,
  CreditCard,
  Landmark,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import Swal from "sweetalert2";
import withReactContent from "sweetalert2-react-content";
import { getMyBusiness } from "../../services/businesses.service";
import {
  deleteCashRegisterEntry,
  getCashRegisterEntries,
  registerCashSale,
  updateCashRegisterEntry,
} from "../../services/cash-register.service";
import {
  createProduct,
  getProducts,
} from "../../services/inventory.service";
import type {
  CashRegisterEntry,
  CashRegisterItemType,
  PaymentMethod,
  Product,
} from "../../types";
import { createService, getServices } from "../../services/services.service";
import type { Service } from "../../types";
import Loading from "../../components/Loading/Loading";
import styles from "./Style/CashRegister.module.css";
import { formatCurrency, type CurrencyCode } from "../../lib/currency";

const paymentLabels: Record<PaymentMethod, string> = {
  cash: "Efectivo",
  transfer: "Transferencia",
  card: "Tarjeta",
};

const paymentIcons: Record<PaymentMethod, typeof Banknote> = {
  cash: Banknote,
  transfer: Landmark,
  card: CreditCard,
};

const ReactSwal = withReactContent(Swal);

type CartLine = {
  item: SaleItem;
  quantity: number;
  unitPrice: string;
};

type SaleItem = {
  key: string;
  name: string;
  price: number;
  kind: "service" | "product";
  detail: string;
  productId: string | null;
};

type SaleEditDraft = {
  description: string;
  amount: string;
  paymentMethod: PaymentMethod;
  itemType: CashRegisterItemType | "";
};

function localDateKey(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function CashRegister() {
  const [date, setDate] = useState(localDateKey(new Date()));
  const [saleDate, setSaleDate] = useState(localDateKey(new Date()));
  const [historicalSaleMode, setHistoricalSaleMode] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [entries, setEntries] = useState<CashRegisterEntry[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [currency, setCurrency] = useState<CurrencyCode>("ARS");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [newItemType, setNewItemType] = useState<"service" | "product">("product");
  const [newItemPrice, setNewItemPrice] = useState("");
  const [newProductQuantity, setNewProductQuantity] = useState("1");
  const [newProductStock, setNewProductStock] = useState("1");
  const [newServiceDuration, setNewServiceDuration] = useState("30");
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [saleEditDraft, setSaleEditDraft] = useState<SaleEditDraft | null>(null);
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isCreatingItem, setIsCreatingItem] = useState(false);
  const [isUpdatingPayment, setIsUpdatingPayment] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const timer = window.setInterval(() => setCurrentTime(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    void (async () => {
      setIsLoading(true);
      try {
        const business = await getMyBusiness();
        if (!business) return;
        setCurrency(business.currency_code ?? "ARS");
        const [entryList, serviceList, productList] = await Promise.all([
          getCashRegisterEntries(business.id, date),
          getServices(business.id),
          getProducts(business.id),
        ]);
        setEntries(entryList);
        setServices(serviceList.filter((service) => service.active));
        setProducts(productList);
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "No se pudo cargar la caja",
        );
      } finally {
        setIsLoading(false);
      }
    })();
  }, [date]);

  const saleItems: SaleItem[] = [
    ...services
      .filter((service) => service.kind === "service")
      .map((service) => ({
        key: `service:${service.id}`,
        name: service.name,
        price: service.price,
        kind: "service" as const,
        detail: `${service.duration_minutes} min`,
        productId: null,
      })),
    ...products.map((product) => ({
      key: `product:${product.id}`,
      name: product.name,
      price: product.sale_price,
      kind: "product" as const,
      detail: `${product.stock} ${product.unit} en inventario`,
      productId: product.id,
    })),
  ];
  const filteredItems = saleItems.filter((item) =>
    item.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
  );
  const total = cart.reduce(
    (sum, line) => sum + (Number(line.unitPrice) || 0) * line.quantity,
    0,
  );
  const salesTotal = entries.reduce((sum, entry) => sum + entry.amount, 0);
  const paymentTotals = (Object.keys(paymentLabels) as PaymentMethod[]).reduce(
    (totals, method) => {
      totals[method] = entries.reduce((sum, entry) => {
        const payments = entry.payment_splits?.length
          ? entry.payment_splits
          : [{ payment_method: entry.payment_method, amount: entry.amount }];
        return sum + payments
          .filter((payment) => payment.payment_method === method)
          .reduce((paymentTotal, payment) => paymentTotal + payment.amount, 0);
      }, 0);
      return totals;
    },
    { cash: 0, transfer: 0, card: 0 } as Record<PaymentMethod, number>,
  );

  function addToCart(item: SaleItem) {
    if (item.productId) {
      const product = products.find((candidate) => candidate.id === item.productId);
      const currentQuantity =
        cart.find((line) => line.item.key === item.key)?.quantity ?? 0;
      if (!product || currentQuantity >= product.stock) {
        setError(
          product
            ? `Stock insuficiente de ${product.name}. Disponible: ${product.stock} ${product.unit}.`
            : "No se encontró el producto en el inventario.",
        );
        return;
      }
    }

    setError("");
    setCart((current) => {
      const existingLine = current.find((line) => line.item.key === item.key);
      if (existingLine) {
        if (item.kind === "service") return current;
        return current.map((line) =>
          line.item.key === item.key
            ? { ...line, quantity: line.quantity + 1 }
            : line,
        );
      }
      return [...current, { item, quantity: 1, unitPrice: String(item.price) }];
    });
    setSearch("");
  }

  function removeFromCart(index: number) {
    setCart((current) => current.filter((_, itemIndex) => itemIndex !== index));
  }

  function updateCartQuantity(index: number, quantity: number) {
    if (!Number.isInteger(quantity) || quantity < 1) return;
    const line = cart[index];
    if (line?.item.productId) {
      const product = products.find((candidate) => candidate.id === line.item.productId);
      if (!product || quantity > product.stock) {
        setError(
          product
            ? `Stock insuficiente de ${product.name}. Disponible: ${product.stock} ${product.unit}.`
            : "No se encontró el producto en el inventario.",
        );
        return;
      }
    }
    setError("");
    setCart((current) =>
      current.map((line, itemIndex) =>
        itemIndex === index ? { ...line, quantity } : line,
      ),
    );
  }

  function updateCartPrice(index: number, unitPrice: string) {
    setCart((current) =>
      current.map((line, lineIndex) =>
        lineIndex === index ? { ...line, unitPrice } : line,
      ),
    );
  }

  async function createAndAddItem() {
    const name = search.trim();
    const letterCount = name.match(/\p{L}/gu)?.length ?? 0;
    const price = Number(newItemPrice);
    const quantity = Number(newProductQuantity);
    const initialStock = Number(newProductStock);
    if (letterCount < 5) {
      setError("El nombre debe tener más de 4 letras.");
      return;
    }
    if (
      !Number.isFinite(price) ||
      price < 0 ||
      (newItemType === "product" &&
        (!Number.isInteger(quantity) ||
          quantity < 1 ||
          !Number.isInteger(initialStock) ||
          initialStock < quantity)) ||
      (newItemType === "service" &&
        (!Number.isInteger(Number(newServiceDuration)) ||
          Number(newServiceDuration) < 1))
    ) {
      setError("Ingresá un precio válido y completá los datos requeridos.");
      return;
    }

    try {
      setError("");
      setIsCreatingItem(true);
      const business = await getMyBusiness();
      if (!business) return;
      if (newItemType === "service") {
        const service = await createService({
          business_id: business.id,
          name,
          kind: "service",
          duration_minutes: Number(newServiceDuration),
          price,
          active: true,
        });
        setServices((current) => [...current, service]);
        setCart((current) => [
          ...current,
          {
            item: {
              key: `service:${service.id}`,
              name: service.name,
              price: service.price,
              kind: "service",
              detail: `${service.duration_minutes} min`,
              productId: null,
            },
            quantity: 1,
            unitPrice: String(service.price),
          },
        ]);
      } else {
        const product = await createProduct({
          business_id: business.id,
          name,
          sku: null,
          category: null,
          stock: initialStock,
          minimum_stock: 0,
          unit: "unidad",
          cost_price: 0,
          sale_price: price,
          description: null,
        });
        setProducts((current) => [...current, product]);
        setCart((current) => [
          ...current,
          {
            item: {
              key: `product:${product.id}`,
              name: product.name,
              price: product.sale_price,
              kind: "product",
              detail: `${product.stock} ${product.unit} en inventario`,
              productId: product.id,
            },
            quantity,
            unitPrice: String(product.sale_price),
          },
        ]);
      }
      setSearch("");
      setNewItemPrice("");
      setNewProductQuantity("1");
      setNewProductStock("1");
      setNewServiceDuration("30");
    } catch (createError) {
      setError(
        createError instanceof Error
          ? createError.message
          : "No se pudo crear el artículo",
      );
    } finally {
      setIsCreatingItem(false);
    }
  }

  async function addEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const entryDate = historicalSaleMode
      ? saleDate
      : localDateKey(new Date());
    if (historicalSaleMode && (!saleDate || saleDate > localDateKey(new Date()))) {
      setError("Elegí una fecha válida de hoy o anterior para registrar la venta.");
      return;
    }
    if (cart.length === 0) {
      setError(
        "Agregá al menos un producto o servicio para registrar la venta.",
      );
      return;
    }
    if (
      cart.some((line) => {
        const unitPrice = Number(line.unitPrice);
        return !Number.isFinite(unitPrice) || unitPrice < 0;
      }) || total <= 0
    ) {
      setError("Revisá los precios: deben ser válidos y el total debe ser mayor a cero.");
      return;
    }
    try {
      setIsSaving(true);
      const business = await getMyBusiness();
      if (!business) return;
      const result = await registerCashSale({
        businessId: business.id,
        date: entryDate,
        description: cart
          .map(({ item, quantity }) => `${item.name} x ${quantity}`)
          .join(", "),
        amount: total,
        paymentMethod,
        itemType: cart.every((line) => line.item.kind === cart[0].item.kind)
          ? cart[0].item.kind
          : "mixed",
        productItems: cart
          .filter((line): line is CartLine & { item: SaleItem & { productId: string } } =>
            line.item.productId !== null,
          )
          .map((line) => ({
            productId: line.item.productId,
            quantity: line.quantity,
            unitPrice: Number(line.unitPrice),
          })),
        clientName: clientName.trim() || null,
        clientEmail: clientEmail.trim() || null,
        notes: notes.trim() || null,
      });
      if (entryDate === date) {
        setEntries((current) => [result.entry, ...current]);
      } else {
        setDate(entryDate);
      }
      setProducts((current) =>
        current.map((product) =>
          result.products.find((updated) => updated.id === product.id) ?? product,
        ),
      );
      setCart([]);
      setClientName("");
      setClientEmail("");
      setNotes("");
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "No se pudo guardar el movimiento",
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function removeEntry(id: string) {
    const entry = entries.find((item) => item.id === id);
    if (!entry) return;

    const confirmation = await ReactSwal.fire({
      title: "¿Eliminar venta?",
      text: `Se eliminará la venta de ${formatCurrency(entry.amount, currency)}. Esta acción no se puede deshacer.`,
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
      const restockedProducts = await deleteCashRegisterEntry(id);
      setEntries((current) => current.filter((entry) => entry.id !== id));
      setProducts((current) =>
        current.map((product) =>
          restockedProducts.find((updated) => updated.id === product.id) ?? product,
        ),
      );
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "No se pudo eliminar el movimiento",
      );
    }
  }

  async function saveSaleChanges() {
    if (!editingEntryId || !saleEditDraft) return;
    const amount = Number(saleEditDraft.amount);
    if (!saleEditDraft.description.trim() || !Number.isFinite(amount) || amount <= 0) {
      setError("Ingresá un detalle y un importe mayor a cero.");
      return;
    }

    try {
      setError("");
      setIsUpdatingPayment(true);
      const updatedEntry = await updateCashRegisterEntry({
        id: editingEntryId,
        description: saleEditDraft.description.trim(),
        amount,
        paymentMethod: saleEditDraft.paymentMethod,
        itemType: saleEditDraft.itemType || null,
      });
      setEntries((current) =>
        current.map((entry) => entry.id === editingEntryId ? updatedEntry : entry),
      );
      setEditingEntryId(null);
      setSaleEditDraft(null);
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : "No se pudo actualizar la venta",
      );
    } finally {
      setIsUpdatingPayment(false);
    }
  }

  if (isLoading) {
    return (
      <main className={styles.page}>
        <div className={styles.pageLoader}>
          <Loading label="Cargando caja..." size="lg" />
        </div>
      </main>
    );
  }

  return (
    <section className={`${styles.page} checkout-page`}>
      <header className="checkout-header">
        <div>
          <p className="eyebrow">Terminal de cobro</p>
          <h1>Venta rápida</h1>
          <p>
            {currentTime.toLocaleDateString("es-AR", {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}{" "}
            · {currentTime.toLocaleTimeString("es-AR")}
          </p>
        </div>
        <div className="cashier-identity">
          <UserRound size={18} /> Administrador
        </div>
      </header>
      {error && <p className="error-message">{error}</p>}
      <div className="checkout-layout">
        <form
          className="panel sale-panel"
          onSubmit={(event) => void addEntry(event)}
        >
          <div className="panel-header">
            <div>
              <h2>Venta rápida</h2>
              <p className="panel-subtitle">
                Buscá y agregá productos o servicios.
              </p>
            </div>
            <Plus size={20} style={{ color: "var(--business-primary, #102a43)" }} />
          </div>
          <label className={styles.historicalSaleToggle}>
            <input
              type="checkbox"
              checked={historicalSaleMode}
              onChange={(event) => {
                const enabled = event.target.checked;
                setHistoricalSaleMode(enabled);
                setSaleDate(enabled ? date : localDateKey(new Date()));
              }}
            />
            <span>
              <strong>Registrar una venta de otra fecha</strong>
              <small>La venta quedará registrada en Caja y Reportes con la fecha elegida.</small>
            </span>
          </label>
          {historicalSaleMode && (
            <div className={styles.historicalSaleFields}>
              <label className="field">
                Fecha de la venta
                <input
                  type="date"
                  value={saleDate}
                  max={localDateKey(new Date())}
                  onChange={(event) => setSaleDate(event.target.value)}
                  required
                />
              </label>
              <p>
                La venta quedará registrada en Caja y Reportes en esta fecha. Los productos vendidos se descontarán del stock actual.
              </p>
            </div>
          )}
          <label className="search-field">
            <Search size={18} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Escribí el nombre y seleccioná para agregar..."
            />
          </label>
          {search && (
            <div className="service-results">
              {filteredItems.length === 0 ? (
                <div className="quick-product-form">
                  <strong>No encontramos “{search.trim()}”.</strong>
                  <span>Elegí el tipo y agregalo a esta venta.</span>
                  <div className="quick-item-type" role="group" aria-label="Tipo de artículo">
                    <button
                      type="button"
                      className={newItemType === "service" ? "active" : ""}
                      onClick={() => setNewItemType("service")}
                    >
                      Servicio
                    </button>
                    <button
                      type="button"
                      className={newItemType === "product" ? "active" : ""}
                      onClick={() => setNewItemType("product")}
                    >
                      Producto
                    </button>
                  </div>
                  <label className="field">
                    Precio por unidad
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={newItemPrice}
                      onChange={(event) => setNewItemPrice(event.target.value)}
                      placeholder="0,00"
                    />
                  </label>
                  {newItemType === "product" ? (
                    <>
                      <label className="field">
                        Stock inicial
                        <input
                          type="number"
                          min="1"
                          step="1"
                          required
                          value={newProductStock}
                          onChange={(event) => setNewProductStock(event.target.value)}
                        />
                      </label>
                      <label className="field">
                        Cantidad para esta venta
                        <input
                          type="number"
                          min="1"
                          max={newProductStock}
                          step="1"
                          required
                          value={newProductQuantity}
                          onChange={(event) => setNewProductQuantity(event.target.value)}
                        />
                      </label>
                    </>
                  ) : (
                    <label className="field">
                      Duración (minutos)
                      <input
                        type="number"
                        min="1"
                        step="1"
                        required
                        value={newServiceDuration}
                        onChange={(event) => setNewServiceDuration(event.target.value)}
                      />
                    </label>
                  )}
                  <button
                    type="button"
                    className="button-primary"
                    disabled={isCreatingItem}
                    onClick={() => void createAndAddItem()}
                  >
                    <Plus size={16} />
                    {isCreatingItem ? "Creando..." : "Crear y agregar"}
                  </button>
                </div>
              ) : (
                filteredItems.map((item) => (
                  <button
                    type="button"
                    key={item.key}
                    onClick={() => addToCart(item)}
                    disabled={Boolean(
                      item.productId &&
                      (products.find((product) => product.id === item.productId)?.stock ?? 0) < 1,
                    )}
                  >
                    <span>
                      {item.name}
                      <small>{item.detail}</small>
                    </span>
                    <strong>{formatCurrency(item.price, currency)}</strong>
                  </button>
                ))
              )}
            </div>
          )}
          <div className="cart-list">
            {cart.length === 0 ? (
              <p className="empty-state">
                Agregá productos para iniciar la venta
              </p>
            ) : (
              cart.map(({ item, quantity, unitPrice }, index) => (
                <div className="cart-row" data-kind={item.kind} key={item.key}>
                  <div>
                    <strong>{item.name}</strong>
                    <small>{item.detail}</small>
                  </div>
                  <span className="cart-line-field">
                    Tipo
                    <strong>{item.kind === "product" ? "Producto" : "Servicio"}</strong>
                  </span>
                  {item.kind === "product" && (
                    <label className="cart-quantity">
                      Cant.
                      <input
                        type="number"
                        min="1"
                        max={
                          item.productId
                            ? products.find((product) => product.id === item.productId)?.stock
                            : undefined
                        }
                        step="1"
                        value={quantity}
                        aria-label={`Cantidad de ${item.name}`}
                        onChange={(event) =>
                          updateCartQuantity(index, Number(event.target.value))
                        }
                      />
                    </label>
                  )}
                  <label className="cart-line-field cart-line-price">
                    Precio unitario
                    {item.productId ? (
                      <strong>{formatCurrency(Number(unitPrice) || 0, currency)}</strong>
                    ) : (
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={unitPrice}
                        aria-label={`Precio unitario de ${item.name}`}
                        onChange={(event) => updateCartPrice(index, event.target.value)}
                      />
                    )}
                    <small>{formatCurrency((Number(unitPrice) || 0) * quantity, currency)} subtotal</small>
                  </label>
                  <button
                    className="icon-button"
                    type="button"
                    title="Quitar producto"
                    aria-label={`Quitar ${item.name}`}
                    onClick={() => removeFromCart(index)}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))
            )}
          </div>
          <fieldset className="payment-options">
            <legend>Medio de pago</legend>
            <div>
              {(Object.keys(paymentLabels) as PaymentMethod[]).map((method) => {
                const Icon = paymentIcons[method];
                return (
                  <button
                    className={paymentMethod === method ? "active" : ""}
                    type="button"
                    key={method}
                    onClick={() => setPaymentMethod(method)}
                  >
                    <Icon size={18} />
                    {paymentLabels[method]}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <div className="checkout-total">
            <span>Total</span>
            <strong>{formatCurrency(total, currency)}</strong>
          </div>
          <div className="checkout-fields">
            <label className="field">
              Buscar cliente (opcional)
              <input
                value={clientName}
                onChange={(event) => setClientName(event.target.value)}
                placeholder="Nombre del cliente..."
              />
            </label>
            <label className="field">
              Email (recibo, opcional)
              <input
                type="email"
                value={clientEmail}
                onChange={(event) => setClientEmail(event.target.value)}
                placeholder="email@ejemplo.com"
              />
            </label>
            <label className="field field-wide">
              Notas (opcional)
              <textarea
                rows={2}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="..."
              />
            </label>
          </div>
          <button
            className="button-primary checkout-submit"
            type="submit"
            disabled={isSaving || cart.length === 0}
          >
            <Check size={18} />
            {isSaving ? <Loading label="Registrando..." inline size="sm" /> : "Registrar venta"}
          </button>
        </form>
        <aside className="panel payment-queue">
          <div className="panel-header">
            <div>
              <h2>Resumen del día</h2>
              <p className="panel-subtitle">
                {date === localDateKey(new Date())
                  ? "Ventas registradas hoy"
                  : `Ventas registradas el ${date}`}
              </p>
            </div>
            <span className="queue-status">
              <Check size={15} /> {entries.length}
            </span>
          </div>
          <div className="cash-summary-total">
            <span>Total vendido</span>
            <strong>{formatCurrency(salesTotal, currency)}</strong>
          </div>
          <div className="payment-summary">
            {(Object.keys(paymentLabels) as PaymentMethod[]).map((method) => {
              const Icon = paymentIcons[method];
              return (
                <div className="payment-summary-row" key={method}>
                  <span>
                    <Icon size={16} /> {paymentLabels[method]}
                  </span>
                  <strong>{formatCurrency(paymentTotals[method], currency)}</strong>
                </div>
              );
            })}
          </div>
        </aside>
      </div>
      <div className="panel daily-sales">
        <div className="panel-header">
          <div>
            <h2>Ventas del día</h2>
            <p className="panel-subtitle">
              {date === localDateKey(new Date())
                ? "Movimientos registrados hoy"
                : `Movimientos del ${date}`}
            </p>
          </div>
          <label className="date-picker">
            Fecha
            <input
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </label>
        </div>
        {entries.length === 0 ? (
          <p className="empty-state">Todavía no hay ventas registradas.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Detalle</th>
                  <th>Cliente</th>
                  <th>Tipo</th>
                  <th>Medio</th>
                  <th>Total</th>
                  <th aria-label="Acciones" />
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={entry.id}>
                    <td>
                      {editingEntryId === entry.id ? (
                        <input
                          className="cash-entry-edit-input cash-entry-description-input"
                          value={saleEditDraft?.description ?? ""}
                          aria-label={`Detalle de ${entry.description}`}
                          onChange={(event) =>
                            setSaleEditDraft((current) => current ? {
                              ...current,
                              description: event.target.value,
                            } : current)
                          }
                        />
                      ) : <strong>{entry.description}</strong>}
                      {entry.notes && editingEntryId !== entry.id && (
                        <>
                          <br />
                          <small className="muted">{entry.notes}</small>
                        </>
                      )}
                    </td>
                    <td>{entry.client_name ?? "Consumidor final"}</td>
                    <td>
                      {editingEntryId === entry.id ? (
                        <select
                          className="payment-method-select"
                          value={saleEditDraft?.itemType ?? ""}
                          aria-label={`Tipo de ${entry.description}`}
                          onChange={(event) =>
                            setSaleEditDraft((current) => current ? {
                              ...current,
                              itemType: event.target.value as CashRegisterItemType | "",
                            } : current)
                          }
                        >
                          <option value="">Sin clasificar</option>
                          <option value="service">Servicio</option>
                          <option value="product">Producto</option>
                          <option value="mixed">Mixta</option>
                        </select>
                      ) : (
                        <span className="payment-badge">
                          {entry.item_type === "service"
                            ? "Servicio"
                            : entry.item_type === "product"
                              ? "Producto"
                              : entry.item_type === "mixed"
                                ? "Mixta"
                                : "Sin clasificar"}
                        </span>
                      )}
                    </td>
                    <td>
                      {editingEntryId === entry.id ? (
                        <select
                          className="payment-method-select"
                          value={saleEditDraft?.paymentMethod ?? entry.payment_method}
                          aria-label={`Medio de pago de ${entry.description}`}
                          onChange={(event) =>
                            setSaleEditDraft((current) => current ? {
                              ...current,
                              paymentMethod: event.target.value as PaymentMethod,
                            } : current)
                          }
                        >
                          {(Object.keys(paymentLabels) as PaymentMethod[]).map((method) => (
                            <option key={method} value={method}>{paymentLabels[method]}</option>
                          ))}
                        </select>
                      ) : (
                        <span className="payment-badge">
                          {entry.payment_splits?.length
                            ? entry.payment_splits.map((payment) =>
                                `${paymentLabels[payment.payment_method]} ${formatCurrency(payment.amount, currency)}`,
                              ).join(" · ")
                            : paymentLabels[entry.payment_method]}
                        </span>
                      )}
                    </td>
                    <td>
                      {editingEntryId === entry.id ? (
                        <input
                          className="cash-entry-edit-input cash-entry-amount-input"
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={saleEditDraft?.amount ?? ""}
                          aria-label={`Importe de ${entry.description}`}
                          onChange={(event) =>
                            setSaleEditDraft((current) => current ? {
                              ...current,
                              amount: event.target.value,
                            } : current)
                          }
                        />
                      ) : <strong>{formatCurrency(entry.amount, currency)}</strong>}
                    </td>
                    <td>
                      <div className="cash-entry-actions">
                        {editingEntryId === entry.id ? (
                          <>
                            <button
                              className="icon-button"
                              type="button"
                              title="Guardar cambios de venta"
                              aria-label={`Guardar cambios de ${entry.description}`}
                              disabled={isUpdatingPayment}
                              onClick={() => void saveSaleChanges()}
                            >
                              <Check size={16} />
                            </button>
                            <button
                              className="icon-button"
                              type="button"
                              title="Cancelar edición"
                              aria-label={`Cancelar edición de ${entry.description}`}
                              disabled={isUpdatingPayment}
                              onClick={() => {
                                setEditingEntryId(null);
                                setSaleEditDraft(null);
                              }}
                            >
                              <X size={16} />
                            </button>
                          </>
                        ) : (
                          <button
                            className="icon-button"
                            type="button"
                            title="Editar venta"
                            aria-label={`Editar venta ${entry.description}`}
                            onClick={() => {
                              setSaleEditDraft({
                                description: entry.description,
                                amount: String(entry.amount),
                                paymentMethod: entry.payment_method,
                                itemType: entry.item_type ?? "",
                              });
                              setEditingEntryId(entry.id);
                            }}
                          >
                            <Pencil size={16} />
                          </button>
                        )}
                        <button
                          className="icon-button"
                          type="button"
                          title="Eliminar venta"
                          aria-label={`Eliminar ${entry.description}`}
                          onClick={() => void removeEntry(entry.id)}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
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
