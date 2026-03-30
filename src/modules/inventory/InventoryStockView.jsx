import { useMemo, useState } from "react";
import { Card, EmptyState, Loader } from "../../components";
import { G } from "../../theme";

export default function InventoryStockView({ stockRows, loading, warehouseLabel }) {
  const [query, setQuery] = useState("");

  const filteredRows = useMemo(() => {
    const text = query.trim().toLowerCase();
    if (!text) {
      return stockRows;
    }

    return stockRows.filter((row) => {
      const source = [row._productName, row._sku, row._warehouseName].join(" ").toLowerCase();
      return source.includes(text);
    });
  }, [query, stockRows]);

  if (loading) {
    return <Loader />;
  }

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "end", flexWrap: "wrap", marginBottom: 14 }}>
        <div>
          <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 6 }}>Stock por Almacen</h2>
          <p style={{ color: G.muted, fontSize: 13 }}>
            {warehouseLabel ? `Mostrando existencias para ${warehouseLabel}` : "Selecciona un almacen para ver existencias"}
          </p>
        </div>

        <div style={{ width: 260 }}>
          <label style={{ display: "block", marginBottom: 6, fontSize: 11, color: G.muted }}>Buscar item</label>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Nombre, SKU o almacen"
            style={{ width: "100%" }}
          />
        </div>
      </div>

      <Card>
        {!filteredRows.length ? (
          <EmptyState text="No hay items para este almacen" />
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>SKU</th>
                  <th>Almacen</th>
                  <th>Stock</th>
                  <th>Minimo</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((row) => (
                  <tr key={row._id}>
                    <td>{row._productName}</td>
                    <td>{row._sku || "-"}</td>
                    <td>{row._warehouseName || "-"}</td>
                    <td style={{ fontWeight: 700 }}>{row._quantity}</td>
                    <td>{row._minStock}</td>
                    <td>
                      <span
                        style={{
                          padding: "3px 8px",
                          borderRadius: 999,
                          fontSize: 11,
                          fontWeight: 700,
                          background: row._isLowStock ? `${G.danger}22` : `${G.accent}22`,
                          color: row._isLowStock ? G.danger : G.accent,
                          border: `1px solid ${row._isLowStock ? `${G.danger}55` : `${G.accent}55`}`,
                        }}
                      >
                        {row._isLowStock ? "Bajo" : "Normal"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
