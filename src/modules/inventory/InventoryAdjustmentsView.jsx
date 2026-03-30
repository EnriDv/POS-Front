import { useEffect, useMemo, useState } from "react";
import { Btn, Card, Field, Toast } from "../../components";
import { G } from "../../theme";

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export default function InventoryAdjustmentsView({ apis, companyId, warehouseOptions, onAdjusted }) {
  const [products, setProducts] = useState([]);
  const [toast, setToast] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    productId: "",
    warehouseId: "",
    movementType: "IN",
    quantity: 1,
    reference: "",
    notes: "",
  });

  const productOptions = useMemo(
    () =>
      products.map((item, index) => {
        const value = toNumber(item.id ?? item.productId ?? index + 1, index + 1);
        return { value, label: item.name ?? item.sku ?? `Producto ${value}` };
      }),
    [products]
  );

  useEffect(() => {
    let active = true;

    const loadProducts = async () => {
      try {
        const data = await apis.inv.get(`/api/Product/company/${companyId}`);
        if (!active) {
          return;
        }
        setProducts(Array.isArray(data) ? data : []);
      } catch {
        if (active) {
          setProducts([]);
        }
      }
    };

    loadProducts();

    return () => {
      active = false;
    };
  }, [apis, companyId]);

  useEffect(() => {
    if (warehouseOptions.length && !form.warehouseId) {
      setForm((prev) => ({ ...prev, warehouseId: warehouseOptions[0].value }));
    }
  }, [warehouseOptions, form.warehouseId]);

  const showToast = (msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 2600);
  };

  const submit = async () => {
    if (!form.productId || !form.warehouseId || !form.quantity) {
      showToast("Completa producto, almacen y cantidad", "error");
      return;
    }

    setSubmitting(true);

    try {
      await apis.inv.post(`/api/company/${companyId}/inventory/adjustments`, {
        productId: toNumber(form.productId),
        warehouseId: toNumber(form.warehouseId),
        movementType: form.movementType,
        quantity: toNumber(form.quantity),
        reference: form.reference || null,
        notes: form.notes || null,
        date: new Date().toISOString(),
      });

      showToast("Ajuste aplicado");
      setForm((prev) => ({ ...prev, quantity: 1, reference: "", notes: "" }));
      onAdjusted?.();
    } catch {
      showToast("No se pudo aplicar el ajuste", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 6 }}>Ajuste de Stock</h2>
      <p style={{ color: G.muted, fontSize: 13, marginBottom: 18 }}>
        Registra movimientos manuales por almacen y producto.
      </p>

      <Card style={{ maxWidth: 560 }}>
        <Field
          label="Producto"
          value={form.productId}
          options={productOptions}
          onChange={(value) => setForm((prev) => ({ ...prev, productId: value }))}
        />

        <Field
          label="Almacen"
          value={form.warehouseId}
          options={warehouseOptions}
          onChange={(value) => setForm((prev) => ({ ...prev, warehouseId: value }))}
        />

        <Field
          label="Tipo de movimiento"
          value={form.movementType}
          options={[
            { value: "IN", label: "Entrada" },
            { value: "OUT", label: "Salida" },
            { value: "ADJUST", label: "Ajuste" },
          ]}
          onChange={(value) => setForm((prev) => ({ ...prev, movementType: value }))}
        />

        <Field
          label="Cantidad"
          type="number"
          value={form.quantity}
          onChange={(value) => setForm((prev) => ({ ...prev, quantity: value }))}
        />

        <Field
          label="Referencia"
          value={form.reference}
          onChange={(value) => setForm((prev) => ({ ...prev, reference: value }))}
        />

        <Field
          label="Notas"
          value={form.notes}
          onChange={(value) => setForm((prev) => ({ ...prev, notes: value }))}
        />

        <Btn onClick={submit} disabled={submitting}>
          {submitting ? "Aplicando..." : "Aplicar movimiento"}
        </Btn>
      </Card>

      {toast && <Toast msg={toast.msg} type={toast.type} />}
    </div>
  );
}
