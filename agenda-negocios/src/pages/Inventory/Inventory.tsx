import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import {
  Download,
  Pencil,
  FileUp,
  Package,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Wrench,
} from "lucide-react";
import Swal from "sweetalert2";
import withReactContent from "sweetalert2-react-content";
import { getMyBusiness } from "../../services/businesses.service";
import { createService, getServices } from "../../services/services.service";
import {
  createProduct,
  deleteProduct,
  getProducts,
  updateProduct,
  updateProductBySku,
  updateProductStock,
} from "../../services/inventory.service";
import type { Product, Service } from "../../types";
import Loading from "../../components/Loading/Loading";
import styles from "./Style/Inventory.module.css";
import { formatCurrency, type CurrencyCode } from "../../lib/currency";

type Tab = "products" | "services";
type ImportMode = "new" | "upsert";
const ReactSwal = withReactContent(Swal);
const normalize = (value: string) => value.trim().toLocaleLowerCase();

function parseCsv(text: string) {
  const separator =
    (text.split("\n")[0].match(/;/g) ?? []).length >
    (text.split("\n")[0].match(/,/g) ?? []).length
      ? ";"
      : ",";
  return text
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => {
      const cells: string[] = [];
      let current = "";
      let quoted = false;
      for (const character of line) {
        if (character === '"') quoted = !quoted;
        else if (character === separator && !quoted) {
          cells.push(current.trim());
          current = "";
        } else current += character;
      }
      cells.push(current.trim());
      return cells;
    });
}

export default function Inventory() {
  const [tab, setTab] = useState<Tab>("products");
  const [products, setProducts] = useState<Product[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [currency, setCurrency] = useState<CurrencyCode>("ARS");
  const [showForm, setShowForm] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [search, setSearch] = useState("");
  const [showLowStockOnly, setShowLowStockOnly] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [stockDrafts, setStockDrafts] = useState<Record<string, string>>({});
  const [file, setFile] = useState<File | null>(null);
  const [importMode, setImportMode] = useState<ImportMode>("new");
  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [category, setCategory] = useState("");
  const [stock, setStock] = useState("0");
  const [minimumStock, setMinimumStock] = useState("0");
  const [unit, setUnit] = useState("unidad");
  const [costPrice, setCostPrice] = useState("");
  const [salePrice, setSalePrice] = useState("");
  const [description, setDescription] = useState("");
  const [duration, setDuration] = useState("30");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void (async () => {
      setIsLoading(true);
      try {
        const business = await getMyBusiness();
        if (!business) {
          setError("No se encontró un negocio activo para este usuario.");
          return;
        }
        const [productList, serviceList] = await Promise.all([
          getProducts(business.id),
          getServices(business.id),
        ]);
        setProducts(productList);
        setServices(serviceList);
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "No se pudo cargar el inventario",
        );
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);
  const lowStock = useMemo(
    () =>
      products.filter((product) => product.stock <= product.minimum_stock)
        .length,
    [products],
  );
  const filteredProducts = useMemo(() => {
    const query = normalize(search);
    return products.filter((product) => {
      const matchesSearch =
        !query ||
        [product.name, product.sku ?? "", product.category ?? ""]
          .some((value) => normalize(value).includes(query));
      const matchesStock =
        !showLowStockOnly || product.stock <= product.minimum_stock;
      const matchesCategory =
        !categoryFilter || (product.category ?? "") === categoryFilter;
      return matchesSearch && matchesStock && matchesCategory;
    });
  }, [products, search, showLowStockOnly, categoryFilter]);
  const categories = useMemo(
    () =>
      Array.from(
        new Set(products.map((p) => (p.category ?? "").trim()).filter(Boolean)),
      ).sort((a, b) => a.localeCompare(b)),
    [products],
  );
  const filteredServices = useMemo(() => {
    const query = normalize(search);
    return services.filter(
      (service) =>
        !query ||
        [service.name, service.description ?? ""].some((value) =>
          normalize(value).includes(query),
        ),
    );
  }, [services, search]);

  function resetForm() {
    setEditingProductId(null);
    setName("");
    setSku("");
    setCategory("");
    setStock("0");
    setMinimumStock("0");
    setUnit("unidad");
    setCostPrice("");
    setSalePrice("");
    setDescription("");
    setDuration("30");
  }
  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);
    try {
      const business = await getMyBusiness();
      if (!business) return;
      setCurrency(business.currency_code ?? "ARS");
      if (tab === "products") {
        const productInput = {
          business_id: business.id,
          name,
          sku: sku || null,
          category: category || null,
          stock: Number(stock),
          minimum_stock: Number(minimumStock),
          unit,
          cost_price: Number(costPrice),
          sale_price: Number(salePrice),
          description: description || null,
        };
        const isEditingProduct = editingProductId !== null;
        const product = isEditingProduct
          ? await updateProduct(editingProductId, productInput)
          : await createProduct(productInput);
        setProducts((current) =>
          (isEditingProduct
            ? current.map((item) => item.id === product.id ? product : item)
            : [...current, product]
          ).sort((a, b) => a.name.localeCompare(b.name)),
        );
        resetForm();
        setShowForm(false);
        setMessage(isEditingProduct ? "Producto actualizado." : "Producto agregado al inventario.");
      } else {
        const service = await createService({
          business_id: business.id,
          name,
          description: description || null,
          kind: "service",
          duration_minutes: Number(duration),
          price: Number(salePrice),
          active: true,
        });
        setServices((current) =>
          [...current, service].sort((a, b) => a.name.localeCompare(b.name)),
        );
        resetForm();
        setShowForm(false);
        setMessage("Servicio agregado al catálogo.");
      }
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "No se pudo guardar",
      );
    } finally {
      setIsSubmitting(false);
    }
  }
  function editProduct(product: Product) {
    setError("");
    setMessage("");
    setEditingProductId(product.id);
    setName(product.name);
    setSku(product.sku ?? "");
    setCategory(product.category ?? "");
    setStock(String(product.stock));
    setMinimumStock(String(product.minimum_stock));
    setUnit(product.unit);
    setCostPrice(String(product.cost_price));
    setSalePrice(String(product.sale_price));
    setDescription(product.description ?? "");
    setTab("products");
    setShowForm(true);
  }

  async function removeProduct(product: Product) {
    const confirmation = await ReactSwal.fire({
      title: "¿Eliminar producto?",
      text: `Se eliminará ${product.name} del inventario. Esta acción no se puede deshacer.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Sí, eliminar",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#a04d45",
      reverseButtons: true,
      focusCancel: true,
    });
    if (!confirmation.isConfirmed) return;

    try {
      setError("");
      await deleteProduct(product.id);
      setProducts((current) => current.filter((item) => item.id !== product.id));
      if (editingProductId === product.id) {
        resetForm();
        setShowForm(false);
      }
      setMessage(`Producto eliminado: ${product.name}.`);
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "No se pudo eliminar el producto",
      );
    }
  }
  async function changeStock(product: Product, amount: string) {
    const next = Number(amount);
    if (!Number.isFinite(next) || next < 0) return;
    try {
      setError("");
      const updated = await updateProductStock(product.id, next);
      setProducts((current) =>
        current.map((item) => (item.id === product.id ? updated : item)),
      );
      setStockDrafts((current) => {
        const { [product.id]: _savedDraft, ...remaining } = current;
        return remaining;
      });
      setMessage(`Stock actualizado: ${product.name}.`);
    } catch (stockError) {
      setError(
        stockError instanceof Error
          ? stockError.message
          : "No se pudo actualizar el stock",
      );
    }
  }
  function saveStockDraft(product: Product) {
    const draft = stockDrafts[product.id];
    if (draft === undefined) return;
    const next = Number(draft);
    if (!draft.trim() || !Number.isFinite(next) || next < 0) {
      setError("Ingresá una cantidad de stock válida (igual o mayor a cero).");
      setStockDrafts((current) => {
        const { [product.id]: _invalidDraft, ...remaining } = current;
        return remaining;
      });
      return;
    }
    if (next === product.stock) {
      setStockDrafts((current) => {
        const { [product.id]: _unchangedDraft, ...remaining } = current;
        return remaining;
      });
      return;
    }
    void changeStock(product, draft);
  }
  async function exportExcel() {
    setIsExporting(true);
    try {
      const { default: ExcelJS } = await import("exceljs");
      const exportedAt = new Date();
      const totalCostValue = products.reduce(
        (total, product) => total + product.stock * product.cost_price,
        0,
      );
      const potentialSaleValue = products.reduce(
        (total, product) => total + product.stock * product.sale_price,
        0,
      );
      const productRows = products.map((product) => ({
        Producto: product.name,
        SKU: product.sku ?? "",
        Categoría: product.category ?? "",
        Stock: product.stock,
        "Stock mínimo": product.minimum_stock,
        Unidad: product.unit,
        "Precio costo": product.cost_price,
        "Precio venta": product.sale_price,
        Moneda: currency,
        Estado: product.stock <= product.minimum_stock ? "Stock bajo" : "Disponible",
        Descripción: product.description ?? "",
        "Fecha de alta": new Date(product.created_at),
      }));
      const serviceRows = services.map((service) => ({
        Nombre: service.name,
        Tipo: service.kind === "product" ? "Producto listo para entregar" : "Servicio con turno",
        Descripción: service.description ?? "",
        Duración: service.kind === "product" ? "Listo para entregar" : `${service.duration_minutes} min`,
        Precio: service.price,
        Moneda: currency,
        Estado: service.active ? "Activo" : "Inactivo",
        "Fecha de alta": new Date(service.created_at),
      }));

      const workbook = new ExcelJS.Workbook();
      workbook.creator = "Agenda Negocios";
      workbook.created = exportedAt;
      workbook.modified = exportedAt;

      const summarySheet = workbook.addWorksheet("Resumen");
      summarySheet.columns = [
        { key: "metric", width: 34 },
        { key: "value", width: 24 },
        { key: "detail", width: 48 },
      ];
      summarySheet.mergeCells("A1:C1");
      summarySheet.getCell("A1").value = "Reporte de inventario";
      summarySheet.getCell("A1").font = {
        bold: true,
        size: 18,
        color: { argb: "FFFFFFFF" },
      };
      summarySheet.getCell("A1").fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF17324D" },
      };
      summarySheet.getRow(1).height = 32;
      summarySheet.mergeCells("A2:C2");
      summarySheet.getCell("A2").value = `Generado el ${exportedAt.toLocaleString("es-AR")}`;
      summarySheet.getCell("A2").font = { italic: true, color: { argb: "FF64748B" } };
      summarySheet.getRow(4).values = ["Métrica", "Valor", "Detalle"];
      summarySheet.addRows([
        ["Productos registrados", products.length, "Productos cargados en el inventario"],
        ["Productos con stock bajo", lowStock, "Stock igual o menor al mínimo configurado"],
        ["Valor del stock al costo", totalCostValue, `Importes expresados en ${currency}`],
        ["Valor potencial de venta", potentialSaleValue, `Importes expresados en ${currency}`],
        ["Servicios y productos del catálogo", services.length, "Elementos registrados en el catálogo"],
        ["Elementos activos del catálogo", services.filter((service) => service.active).length, "Servicios y productos habilitados"],
        ["Moneda del negocio", currency, "Moneda utilizada para los precios"],
      ]);
      summarySheet.getRow(4).font = { bold: true, color: { argb: "FFFFFFFF" } };
      summarySheet.getRow(4).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF285273" },
      };
      summarySheet.getCell("B7").numFmt = "#,##0.00";
      summarySheet.getCell("B8").numFmt = "#,##0.00";
      summarySheet.autoFilter = { from: "A4", to: `C${summarySheet.rowCount}` };
      summarySheet.views = [{ state: "frozen", ySplit: 4 }];

      const productsSheet = workbook.addWorksheet("Productos");
      productsSheet.columns = [
        { header: "Producto", key: "Producto", width: 26 },
        { header: "SKU", key: "SKU", width: 18 },
        { header: "Categoría", key: "Categoría", width: 20 },
        { header: "Stock", key: "Stock", width: 12 },
        { header: "Stock mínimo", key: "Stock mínimo", width: 15 },
        { header: "Unidad", key: "Unidad", width: 14 },
        { header: "Precio costo", key: "Precio costo", width: 16 },
        { header: "Precio venta", key: "Precio venta", width: 16 },
        { header: "Moneda", key: "Moneda", width: 12 },
        { header: "Estado", key: "Estado", width: 16 },
        { header: "Descripción", key: "Descripción", width: 40 },
        { header: "Fecha de alta", key: "Fecha de alta", width: 21 },
      ];
      productsSheet.addRows(productRows);
      productsSheet.getColumn(4).numFmt = "#,##0.##";
      productsSheet.getColumn(5).numFmt = "#,##0.##";
      productsSheet.getColumn(7).numFmt = "#,##0.00";
      productsSheet.getColumn(8).numFmt = "#,##0.00";
      productsSheet.getColumn(12).numFmt = "dd/mm/yyyy hh:mm";
      productsSheet.views = [{ state: "frozen", xSplit: 3, ySplit: 1, topLeftCell: "D2" }];
      productsSheet.autoFilter = {
        from: "A1",
        to: `L${Math.max(1, productsSheet.rowCount)}`,
      };

      products.forEach((product, index) => {
        const row = productsSheet.getRow(index + 2);
        row.alignment = { vertical: "middle" };
        if (product.stock <= product.minimum_stock) {
          row.getCell(10).font = { bold: true, color: { argb: "FFB42318" } };
          row.getCell(10).fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFFEF3F2" },
          };
        }
      });

      const servicesSheet = workbook.addWorksheet("Servicios");
      servicesSheet.columns = [
        { header: "Nombre", key: "Nombre", width: 28 },
        { header: "Tipo", key: "Tipo", width: 30 },
        { header: "Descripción", key: "Descripción", width: 40 },
        { header: "Duración", key: "Duración", width: 22 },
        { header: "Precio", key: "Precio", width: 16 },
        { header: "Moneda", key: "Moneda", width: 12 },
        { header: "Estado", key: "Estado", width: 14 },
        { header: "Fecha de alta", key: "Fecha de alta", width: 21 },
      ];
      servicesSheet.addRows(serviceRows);
      servicesSheet.getColumn(5).numFmt = "#,##0.00";
      servicesSheet.getColumn(8).numFmt = "dd/mm/yyyy hh:mm";
      servicesSheet.views = [{ state: "frozen", xSplit: 2, ySplit: 1, topLeftCell: "C2" }];
      servicesSheet.autoFilter = {
        from: "A1",
        to: `H${Math.max(1, servicesSheet.rowCount)}`,
      };

      for (const sheet of [productsSheet, servicesSheet]) {
        sheet.getRow(1).height = 24;
        sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
        sheet.getRow(1).fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FF17324D" },
        };
        sheet.eachRow((row, rowNumber) => {
          if (rowNumber > 1 && rowNumber % 2 === 0) {
            row.eachCell((cell) => {
              if (!cell.fill || cell.fill.type !== "pattern" || cell.fill.fgColor?.argb !== "FFFEF3F2") {
                cell.fill = {
                  type: "pattern",
                  pattern: "solid",
                  fgColor: { argb: "FFF5F9FC" },
                };
              }
            });
          }
        });
        sheet.pageSetup = {
          orientation: "landscape",
          fitToPage: true,
          fitToWidth: 1,
          fitToHeight: 0,
        };
      }

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const localDate = [
        exportedAt.getFullYear(),
        String(exportedAt.getMonth() + 1).padStart(2, "0"),
        String(exportedAt.getDate()).padStart(2, "0"),
      ].join("-");
      link.href = url;
      link.download = `inventario-${localDate}.xlsx`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setError("");
      setMessage("Excel generado con resumen, valores del stock y tablas filtrables.");
    } catch (exportError) {
      setError(
        exportError instanceof Error
          ? exportError.message
          : "No se pudo exportar el inventario.",
      );
    } finally {
      setIsExporting(false);
    }
  }
  async function importCsv() {
    if (!file) return;
    setIsImporting(true);
    try {
      const business = await getMyBusiness();
      if (!business) return;
      const rows = parseCsv(await file.text());
      const headers = rows.shift()?.map(normalize) ?? [];
      const index = (label: string) => headers.indexOf(normalize(label));
      let added = 0;
      let updated = 0;
      for (const row of rows) {
        const product = {
          business_id: business.id,
          name: row[index("Nombre")] ?? "",
          sku: row[index("SKU")] || null,
          category: row[index("Categoría")] || null,
          stock: Number(row[index("Stock")] || 0),
          minimum_stock: Number(row[index("Stock mínimo")] || 0),
          unit: row[index("Unidad")] || "unidad",
          cost_price: Number(row[index("Precio costo")] || 0),
          sale_price: Number(row[index("Precio venta")] || 0),
          description: row[index("Descripción")] || null,
        };
        if (!product.name) continue;
        if (importMode === "upsert" && product.sku) {
          const existing = await updateProductBySku(
            business.id,
            product.sku,
            product,
          );
          if (existing) {
            updated += 1;
            continue;
          }
        }
        await createProduct(product);
        added += 1;
      }
      setProducts(await getProducts(business.id));
      setMessage(
        `Importación completada: ${added} agregados${updated ? ` y ${updated} actualizados` : ""}.`,
      );
      setShowImport(false);
      setFile(null);
    } catch (importError) {
      setError(
        importError instanceof Error
          ? importError.message
          : "No se pudo importar el CSV",
      );
    } finally {
      setIsImporting(false);
    }
  }
  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    setFile(event.target.files?.[0] ?? null);
  }

  if (isLoading) {
    return (
      <main className={styles.page}>
        <div className={styles.pageLoader}>
          <Loading label="Cargando inventario..." size="lg" />
        </div>
      </main>
    );
  }

  return (
    <section className={styles.page}>
      <header className={`${styles.header} page-header`}>
        <div>
          <p className="eyebrow">Control de productos</p>
          <h1>Inventario y servicios</h1>
          <p>Productos con stock y servicios sin stock, en un mismo lugar.</p>
        </div>
        <div className={styles.actions}>
          <button
            className="button-secondary"
            type="button"
            onClick={() => setShowImport((current) => !current)}
          >
            <FileUp size={17} /> Importar CSV
          </button>
          <button
            className="button-primary"
            type="button"
            onClick={() => {
              resetForm();
              setShowForm((current) => !current);
            }}
          >
            <Plus size={17} /> Agregar{" "}
            {tab === "products" ? "producto" : "servicio"}
          </button>
        </div>
      </header>
      {error && <p className="error-message">{error}</p>}
      {message && <p className="success-message">{message}</p>}
      <div className={styles.summary}>
        <div className={styles.summaryItem}>
          <Package size={19} />
          <strong>{products.length}</strong>
          <span>productos</span>
        </div>
        <div className={styles.summaryItem}>
          <Wrench size={19} />
          <strong>{services.length}</strong>
          <span>servicios</span>
        </div>
        <button
          className={`${styles.summaryItem} ${styles.summaryButton} ${lowStock ? styles.warning : ""} ${showLowStockOnly ? styles.summarySelected : ""}`}
          type="button"
          aria-pressed={showLowStockOnly}
          onClick={() => {
            setTab("products");
            setShowLowStockOnly((current) => !current);
          }}
        >
          <RefreshCw size={19} />
          <strong>{lowStock}</strong>
          <span>stock bajo</span>
        </button>
        <button
          className={styles.exportButton}
          type="button"
          onClick={() => void exportExcel()}
          disabled={isExporting}
        >
          <Download size={17} />
          {isExporting ? <Loading label="Exportando..." inline size="sm" /> : "Exportar Excel"}
        </button>
      </div>
      <div className={`${styles.tabs} segmented-control`}>
        <button
          className={tab === "products" ? "selected" : ""}
          type="button"
          onClick={() => setTab("products")}
        >
          Productos con stock
        </button>
        <button
          className={tab === "services" ? "selected" : ""}
          type="button"
          onClick={() => {
            if (editingProductId) {
              resetForm();
              setShowForm(false);
            }
            setTab("services");
          }}
        >
          Servicios sin stock
        </button>
      </div>
      {showImport && (
        <div className={`panel ${styles.importPanel}`}>
          <div className="panel-header">
            <div>
              <h2>Importar productos desde CSV</h2>
              <p className="panel-subtitle">
                Separador `;` o `,`. Solo Nombre es obligatorio.
              </p>
            </div>
            <FileUp size={20} color="#39714d" />
          </div>
          <label className={styles.fileDrop}>
            Archivo CSV *
            <input
              ref={fileInput}
              type="file"
              accept=".csv,text/csv"
              onChange={chooseFile}
            />
            <span>{file?.name ?? "Seleccioná un archivo CSV"}</span>
          </label>
          <div className={styles.importOptions}>
            <label>
              <input
                type="radio"
                checked={importMode === "new"}
                onChange={() => setImportMode("new")}
              />{" "}
              Solo agregar nuevos productos
            </label>
            <label>
              <input
                type="radio"
                checked={importMode === "upsert"}
                onChange={() => setImportMode("upsert")}
              />{" "}
              Agregar nuevos y actualizar existentes por SKU
            </label>
          </div>
          <button
            className="button-primary"
            type="button"
            disabled={!file || isImporting}
            onClick={() => void importCsv()}
          >
            {isImporting ? <Loading label="Importando..." inline size="sm" /> : "Importar productos"}
          </button>
        </div>
      )}
      {showForm && (
        <form
          className={`panel ${styles.form}`}
          onSubmit={(event) => void submitForm(event)}
        >
          <div className="panel-header">
            <div>
                <h2>
                  {editingProductId
                    ? "Editar producto"
                    : `Agregar ${tab === "products" ? "producto" : "servicio"}`}
                </h2>
              <p className="panel-subtitle">
                {tab === "products"
                  ? "Definí el stock y los precios."
                  : "Los servicios no afectan el stock."}
              </p>
            </div>
          </div>
          <div className="form-grid">
            <label className="field">
              Nombre *
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
              />
            </label>
            {tab === "products" ? (
              <>
                <label className="field">
                  SKU
                  <input
                    value={sku}
                    onChange={(event) => setSku(event.target.value)}
                  />
                </label>
                <label className="field">
                  Categoría
                  <input
                    value={category}
                    onChange={(event) => setCategory(event.target.value)}
                  />
                </label>
                <label className="field">
                  Stock
                  <input
                    type="number"
                    min="0"
                    value={stock}
                    onChange={(event) => setStock(event.target.value)}
                  />
                </label>
                <label className="field">
                  Stock mínimo
                  <input
                    type="number"
                    min="0"
                    value={minimumStock}
                    onChange={(event) => setMinimumStock(event.target.value)}
                  />
                </label>
                <label className="field">
                  Unidad
                  <input
                    value={unit}
                    onChange={(event) => setUnit(event.target.value)}
                  />
                </label>
                <label className="field">
                  Precio costo
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={costPrice}
                    onChange={(event) => setCostPrice(event.target.value)}
                  />
                </label>
              </>
            ) : (
              <label className="field">
                Duración (minutos)
                <input
                  type="number"
                  min="5"
                  step="5"
                  value={duration}
                  onChange={(event) => setDuration(event.target.value)}
                />
              </label>
            )}
            <label className="field">
              Precio venta
              <input
                type="number"
                min="0"
                step="0.01"
                value={salePrice}
                onChange={(event) => setSalePrice(event.target.value)}
                required
              />
            </label>
            <label className="field field-wide">
              Descripción
              <textarea
                rows={2}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </label>
          </div>
          <div className="form-actions">
            <button
              className="button-secondary"
              type="button"
              onClick={() => {
                resetForm();
                setShowForm(false);
              }}
            >
              Cancelar
            </button>
            <button className="button-primary" type="submit" disabled={isSubmitting}>
              {isSubmitting ? <Loading label="Guardando..." inline size="sm" /> : editingProductId ? "Guardar cambios" : `Guardar ${tab === "products" ? "producto" : "servicio"}`}
            </button>
          </div>
        </form>
      )}
      <div className={`panel ${styles.tablePanel}`}>
        <div className="panel-header">
          <div>
            <h2>
              {tab === "products"
                ? `${filteredProducts.length} de ${products.length} productos`
                : `${filteredServices.length} de ${services.length} servicios`}
            </h2>
            <p className="panel-subtitle">
              {tab === "products"
                ? "Actualizá cantidades, revisá alertas y administrá tus productos."
                : "Consultá los servicios disponibles en tu catálogo."}
            </p>
          </div>
          <div className={styles.tableTools}>
            <label className={styles.searchField}>
              <Search size={17} aria-hidden="true" />
              <span className={styles.visuallyHidden}>
                Buscar {tab === "products" ? "productos" : "servicios"}
              </span>
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={
                  tab === "products"
                    ? "Nombre, SKU o categoría"
                    : "Nombre o descripción"
                }
              />
            </label>
            {tab === "products" && (
              <button
                className={`${styles.filterButton} ${showLowStockOnly ? styles.filterSelected : ""}`}
                type="button"
                aria-pressed={showLowStockOnly}
                onClick={() => setShowLowStockOnly((current) => !current)}
              >
                <RefreshCw size={15} />
                Solo stock bajo
              </button>
            )}
            {(search || categoryFilter || showLowStockOnly) && (
              <button
                className={styles.filterButton}
                type="button"
                onClick={() => {
                  setSearch("");
                  setCategoryFilter("");
                  setShowLowStockOnly(false);
                }}
              >
                Limpiar filtros
              </button>
            )}
          </div>
          {tab === "products" && categories.length > 0 && (
            <div className={styles.tableTools} style={{ flexWrap: "wrap" }}>
              <button
                className={`${styles.filterButton} ${!categoryFilter ? styles.filterSelected : ""}`}
                type="button"
                aria-pressed={!categoryFilter}
                onClick={() => setCategoryFilter("")}
              >
                Todos
              </button>
              {categories.map((item) => (
                <button
                  key={item}
                  className={`${styles.filterButton} ${categoryFilter === item ? styles.filterSelected : ""}`}
                  type="button"
                  aria-pressed={categoryFilter === item}
                  onClick={() =>
                    setCategoryFilter(categoryFilter === item ? "" : item)
                  }
                >
                  {item}
                </button>
              ))}
            </div>
          )}
        </div>
        {tab === "products" ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>SKU</th>
                  <th>Categoría</th>
                  <th>Stock</th>
                  <th>Precio venta</th>
                  <th>Estado</th>
                  <th aria-label="Acciones" />
                </tr>
              </thead>
              <tbody key={`${search}|${categoryFilter}|${showLowStockOnly}`}>
                {filteredProducts.map((product) => (
                  <tr key={product.id}>
                    <td>
                      <strong>{product.name}</strong>
                      <br />
                      <small className="muted">{product.unit}</small>
                    </td>
                    <td>{product.sku ?? "-"}</td>
                    <td>{product.category ?? "-"}</td>
                    <td>
                      <input
                        className={styles.stockInput}
                        type="number"
                        min="0"
                        aria-label={`Stock de ${product.name}`}
                        value={stockDrafts[product.id] ?? product.stock}
                        onChange={(event) =>
                          setStockDrafts((current) => ({
                            ...current,
                            [product.id]: event.target.value,
                          }))
                        }
                        onBlur={() => saveStockDraft(product)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.currentTarget.blur();
                          }
                        }}
                      />{" "}
                      <small>/ mín. {product.minimum_stock}</small>
                    </td>
                    <td>{formatCurrency(product.sale_price, currency)}</td>
                    <td>
                      <span
                        className={`status ${product.stock <= product.minimum_stock ? styles.stockLow : ""}`}
                      >
                        {product.stock <= product.minimum_stock
                          ? "Stock bajo"
                          : "Disponible"}
                      </span>
                    </td>
                    <td>
                      <div className={styles.rowActions}>
                        <button
                          className={styles.rowAction}
                          type="button"
                          title={`Editar ${product.name}`}
                          aria-label={`Editar ${product.name}`}
                          onClick={() => editProduct(product)}
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          className={`${styles.rowAction} ${styles.deleteAction}`}
                          type="button"
                          title={`Eliminar ${product.name}`}
                          aria-label={`Eliminar ${product.name}`}
                          onClick={() => void removeProduct(product)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredProducts.length === 0 && (
                  <tr>
                    <td colSpan={7} className={styles.emptyCell}>
                      {products.length === 0
                        ? "Todavía no hay productos. Agregá uno o importá un archivo CSV."
                        : showLowStockOnly && lowStock === 0
                          ? "No hay productos con stock bajo."
                          : "No encontramos productos con esos criterios."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Servicio</th>
                  <th>Duración</th>
                  <th>Precio</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {filteredServices.map((service) => (
                  <tr key={service.id}>
                    <td>
                      <strong>{service.name}</strong>
                      <br />
                      <small className="muted">
                        {service.description ?? "Sin descripción"}
                      </small>
                    </td>
                    <td>
                      {service.kind === "product"
                        ? "Listo para entregar"
                        : `${service.duration_minutes} min`}
                    </td>
                    <td>{formatCurrency(service.price, currency)}</td>
                    <td>
                      <span className="status">
                        {service.active ? "Activo" : "Inactivo"}
                      </span>
                    </td>
                  </tr>
                ))}
                {filteredServices.length === 0 && (
                  <tr>
                    <td colSpan={4} className={styles.emptyCell}>
                      {services.length === 0
                        ? "Todavía no hay servicios en el catálogo."
                        : "No encontramos servicios con esos criterios."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
