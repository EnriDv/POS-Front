import { Card, EmptyState, Loader } from "../../components";
import { G } from "../../theme";

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const formatMoney = (value) =>
  new Intl.NumberFormat("es-BO", { style: "currency", currency: "BOB", maximumFractionDigits: 0 }).format(
    toNumber(value)
  );

const buildStockBuckets = (rows) => {
  const base = { low: 0, normal: 0, high: 0 };

  for (const row of rows) {
    const quantity = toNumber(row._quantity);
    const minStock = toNumber(row._minStock);

    if (minStock > 0 && quantity <= minStock) {
      base.low += 1;
      continue;
    }

    if (quantity <= Math.max(10, minStock * 2)) {
      base.normal += 1;
      continue;
    }

    base.high += 1;
  }

  return [
    { label: "Bajo", value: base.low, color: G.danger },
    { label: "Normal", value: base.normal, color: G.warn },
    { label: "Alto", value: base.high, color: G.accent },
  ];
};

const Bar = ({ label, value, max, color }) => {
  const height = max > 0 ? Math.max(10, Math.round((value / max) * 120)) : 10;

  return (
    <div style={{ flex: 1, minWidth: 90 }}>
      <div style={{ color: G.muted, fontSize: 11, marginBottom: 6 }}>{label}</div>
      <div
        style={{
          height: 130,
          border: `1px solid ${G.border}`,
          borderRadius: 10,
          display: "flex",
          alignItems: "end",
          padding: 8,
          background: `${G.surface}55`,
        }}
      >
        <div
          style={{
            width: "100%",
            height,
            borderRadius: 6,
            background: `linear-gradient(180deg, ${color}, ${color}AA)`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#0a0f17",
            fontWeight: 700,
            fontSize: 12,
          }}
        >
          {value}
        </div>
      </div>
    </div>
  );
};

export default function InventoryDashboardView({ dashboard, stockRows, loading, warehouseLabel }) {
  if (loading) {
    return <Loader />;
  }

  if (!dashboard && !stockRows.length) {
    return <EmptyState text="No hay datos de inventario para mostrar" />;
  }

  const lowStockCount =
    toNumber(dashboard?.lowStockCount, -1) >= 0
      ? toNumber(dashboard?.lowStockCount)
      : stockRows.filter((row) => row._isLowStock).length;

  const totalProducts =
    toNumber(dashboard?.totalProducts, -1) >= 0
      ? toNumber(dashboard?.totalProducts)
      : stockRows.length;

  const totalStockValue =
    toNumber(dashboard?.totalStock, -1) >= 0
      ? toNumber(dashboard?.totalStock)
      : toNumber(dashboard?.totalStockValue);

  const buckets = buildStockBuckets(stockRows);
  const maxBucket = Math.max(...buckets.map((item) => item.value), 0);

  return (
    <div>
      <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 6 }}>Panel de Inventario</h2>
      <p style={{ color: G.muted, marginBottom: 22, fontSize: 13 }}>
        Estado general del inventario {warehouseLabel ? `para ${warehouseLabel}` : "por empresa"}.
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 12, marginBottom: 16 }}>
        <Card>
          <div style={{ color: G.muted, fontSize: 11, marginBottom: 8 }}>PRODUCTOS</div>
          <div style={{ fontSize: 30, color: G.accent, fontWeight: 700 }}>{totalProducts}</div>
        </Card>

        <Card>
          <div style={{ color: G.muted, fontSize: 11, marginBottom: 8 }}>VALOR DE STOCK</div>
          <div style={{ fontSize: 30, color: G.accent, fontWeight: 700 }}>{formatMoney(totalStockValue)}</div>
        </Card>

        <Card>
          <div style={{ color: G.muted, fontSize: 11, marginBottom: 8 }}>BAJO STOCK</div>
          <div style={{ fontSize: 30, color: lowStockCount > 0 ? G.danger : G.accent, fontWeight: 700 }}>{lowStockCount}</div>
        </Card>
      </div>

      <Card>
        <div style={{ marginBottom: 10, fontSize: 14, fontWeight: 600 }}>Grafico de estado del inventario</div>
        {!stockRows.length ? (
          <EmptyState text="Sin movimientos de stock para graficar" />
        ) : (
          <div style={{ display: "flex", gap: 12, alignItems: "end", flexWrap: "wrap" }}>
            {buckets.map((bucket) => (
              <Bar key={bucket.label} label={bucket.label} value={bucket.value} max={maxBucket} color={bucket.color} />
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
