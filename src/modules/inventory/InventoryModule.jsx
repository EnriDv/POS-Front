import { useEffect, useMemo, useState } from "react";
import { Btn, Card, Field } from "../../components";
import { G } from "../../theme";
import InventoryAdjustmentsView from "./InventoryAdjustmentsView";
import InventoryCatalogView from "./InventoryCatalogView";
import InventoryDashboardView from "./InventoryDashboardView";
import InventoryStockView from "./InventoryStockView";

const TABS = [
  { id: "dashboard", label: "Dashboard" },
  { id: "stock", label: "Stock" },
  { id: "catalog", label: "Catalogo" },
  { id: "adjustments", label: "Ajustes" },
];

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const normalizeCompanyOptions = (items) =>
  (Array.isArray(items) ? items : []).map((item, index) => {
    const value = toNumber(item.id ?? item.companyId ?? item.value ?? index + 1, index + 1);
    return {
      value,
      label: item.name ?? item.companyName ?? item.code ?? `Empresa ${value}`,
    };
  });

const normalizeWarehouseOptions = (items) =>
  (Array.isArray(items) ? items : []).map((item, index) => {
    const value = toNumber(item.id ?? item.warehouseId ?? item.value ?? index + 1, index + 1);
    return {
      value,
      label: item.name ?? item.code ?? `Almacen ${value}`,
    };
  });

const normalizeStockRows = (payload, warehouseName = "") => {
  const source = Array.isArray(payload) ? payload : payload?.items ?? payload?.rows ?? payload?.data ?? [];

  return source.map((row, index) => {
    const quantity = toNumber(row.quantity ?? row.stock ?? row.currentStock ?? row.available ?? row.onHand, 0);
    const minStock = toNumber(row.minStock ?? row.minimumStock ?? row.reorderPoint ?? row.safetyStock, 0);
    const isLowStock = minStock > 0 ? quantity <= minStock : quantity <= 5;

    return {
      ...row,
      _id: row.id ?? row.stockId ?? `${row.productId ?? "prod"}-${index}`,
      _productName: row.productName ?? row.name ?? row.product?.name ?? `Producto ${row.productId ?? index + 1}`,
      _sku: row.sku ?? row.productSku ?? row.code ?? "",
      _warehouseName: row.warehouseName ?? row.warehouse?.name ?? warehouseName,
      _quantity: quantity,
      _minStock: minStock,
      _isLowStock: isLowStock,
    };
  });
};

export default function InventoryModule({ apis, companyId, onCompanyChange }) {
  const [activeTab, setActiveTab] = useState("dashboard");
  const [refreshToken, setRefreshToken] = useState(0);

  const [companyOptions, setCompanyOptions] = useState([]);
  const [warehouseOptions, setWarehouseOptions] = useState([]);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState("");

  const [dashboard, setDashboard] = useState(null);
  const [stockRows, setStockRows] = useState([]);

  const [loadingCompanies, setLoadingCompanies] = useState(true);
  const [loadingDashboard, setLoadingDashboard] = useState(true);
  const [loadingStock, setLoadingStock] = useState(true);
  const [errorText, setErrorText] = useState("");

  const activeCompanyId = toNumber(companyId, 1);

  useEffect(() => {
    let active = true;

    const loadCompanies = async () => {
      setLoadingCompanies(true);

      try {
        const companies = await apis.inv.get("/api/Company");
        if (!active) {
          return;
        }

        const normalized = normalizeCompanyOptions(companies);
        setCompanyOptions(normalized);

        if (!normalized.length) {
          return;
        }

        const hasCurrentCompany = normalized.some((item) => item.value === activeCompanyId);
        if (!hasCurrentCompany) {
          onCompanyChange?.(normalized[0].value);
        }
      } catch {
        if (active) {
          setCompanyOptions([]);
        }
      } finally {
        if (active) {
          setLoadingCompanies(false);
        }
      }
    };

    loadCompanies();

    return () => {
      active = false;
    };
  }, [activeCompanyId, apis, onCompanyChange]);

  useEffect(() => {
    let active = true;

    const loadBaseInventory = async () => {
      setLoadingDashboard(true);
      setErrorText("");

      try {
        const [dashboardResponse, warehousesResponse] = await Promise.all([
          apis.inv.get(`/api/company/${activeCompanyId}/inventory/dashboard`),
          apis.inv.get(`/api/Warehouse/company/${activeCompanyId}`),
        ]);

        if (!active) {
          return;
        }

        setDashboard(dashboardResponse ?? null);

        const warehouses = normalizeWarehouseOptions(warehousesResponse);
        setWarehouseOptions(warehouses);

        if (warehouses.length) {
          const currentWarehouse = toNumber(selectedWarehouseId, -1);
          const hasCurrentWarehouse = warehouses.some((item) => item.value === currentWarehouse);
          if (!hasCurrentWarehouse) {
            setSelectedWarehouseId(warehouses[0].value);
          }
        } else {
          setSelectedWarehouseId("");
          setStockRows([]);
        }
      } catch {
        if (active) {
          setDashboard(null);
          setWarehouseOptions([]);
          setSelectedWarehouseId("");
          setErrorText("No se pudo cargar informacion de inventario");
        }
      } finally {
        if (active) {
          setLoadingDashboard(false);
        }
      }
    };

    loadBaseInventory();

    return () => {
      active = false;
    };
  }, [activeCompanyId, apis, refreshToken, selectedWarehouseId]);

  useEffect(() => {
    if (!selectedWarehouseId) {
      setStockRows([]);
      setLoadingStock(false);
      return;
    }

    let active = true;

    const loadWarehouseStock = async () => {
      setLoadingStock(true);

      try {
        const warehouseName = warehouseOptions.find((item) => item.value === toNumber(selectedWarehouseId))?.label ?? "";
        const response = await apis.inv.get(
          `/api/company/${activeCompanyId}/inventory/stock/warehouse/${selectedWarehouseId}`
        );

        if (!active) {
          return;
        }

        setStockRows(normalizeStockRows(response, warehouseName));
      } catch {
        if (active) {
          setStockRows([]);
        }
      } finally {
        if (active) {
          setLoadingStock(false);
        }
      }
    };

    loadWarehouseStock();

    return () => {
      active = false;
    };
  }, [activeCompanyId, apis, refreshToken, selectedWarehouseId, warehouseOptions]);

  const selectedWarehouseLabel = useMemo(() => {
    return warehouseOptions.find((item) => item.value === toNumber(selectedWarehouseId))?.label ?? "";
  }, [selectedWarehouseId, warehouseOptions]);

  const refreshData = () => setRefreshToken((prev) => prev + 1);

  const tabViews = {
    dashboard: (
      <InventoryDashboardView
        dashboard={dashboard}
        stockRows={stockRows}
        loading={loadingDashboard || loadingStock}
        warehouseLabel={selectedWarehouseLabel}
      />
    ),
    stock: <InventoryStockView stockRows={stockRows} loading={loadingStock} warehouseLabel={selectedWarehouseLabel} />,
    catalog: <InventoryCatalogView apis={apis} companyId={activeCompanyId} />,
    adjustments: (
      <InventoryAdjustmentsView
        apis={apis}
        companyId={activeCompanyId}
        warehouseOptions={warehouseOptions}
        onAdjusted={refreshData}
      />
    ),
  };

  return (
    <div>
      <Card style={{ marginBottom: 16 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12, alignItems: "end" }}>
          {companyOptions.length ? (
            <Field
              label="Empresa"
              value={activeCompanyId}
              options={companyOptions}
              onChange={(value) => onCompanyChange?.(toNumber(value, 1))}
            />
          ) : (
            <Field
              label="Empresa ID"
              type="number"
              value={activeCompanyId}
              onChange={(value) => onCompanyChange?.(toNumber(value, 1))}
            />
          )}

          <Field
            label="Almacen"
            value={selectedWarehouseId}
            options={warehouseOptions}
            onChange={(value) => setSelectedWarehouseId(value)}
          />

          <div>
            <Btn onClick={refreshData} disabled={loadingCompanies || loadingDashboard || loadingStock}>
              Recargar datos
            </Btn>
          </div>
        </div>

        {errorText && <div style={{ marginTop: 10, color: G.danger, fontSize: 12 }}>{errorText}</div>}
      </Card>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
        {TABS.map((tab) => (
          <Btn
            key={tab.id}
            variant={activeTab === tab.id ? "primary" : "ghost"}
            onClick={() => setActiveTab(tab.id)}
            style={activeTab === tab.id ? {} : { border: `1px solid ${G.border}` }}
          >
            {tab.label}
          </Btn>
        ))}
      </div>

      {tabViews[activeTab]}
    </div>
  );
}
