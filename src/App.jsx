import { useEffect, useMemo, useState } from "react";
import { createApi } from "./api";
import { Btn } from "./components";
import { InventoryModule } from "./Inventory";
import { PosModule } from "./POS";
import { G, css } from "./theme";

const MODULES = [
  { id: "inventory", label: "Inventario" },
  { id: "pos", label: "Punto de Venta" },
];

const STORAGE_KEYS = {
  companyId: "isw312.companyId",
  locationId: "isw312.locationId",
};

const API_BASES = {
  inv: import.meta.env.VITE_INV_API_BASE || "http://localhost:5026",
  pos: import.meta.env.VITE_POS_API_BASE || "http://localhost:5262",
  sales: import.meta.env.VITE_SALES_API_BASE || "http://localhost:5068",
};

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const getInitialStoredNumber = (key, fallback) => {
  if (typeof window === "undefined") {
    return fallback;
  }

  const value = window.localStorage.getItem(key);
  return toNumber(value, fallback);
};

const normalizeLocationOptions = (items) =>
  (Array.isArray(items) ? items : []).map((item, index) => {
    const value = toNumber(item.id ?? item.locationId ?? item.value ?? index + 1, index + 1);
    const name = String(item.name ?? item.locationName ?? `Sucursal ${value}`).trim();
    const address = String(item.address ?? "").trim();

    return {
      value,
      label: address ? `${name} - ${address}` : name,
    };
  });

export default function App() {
  const [activeModule, setActiveModule] = useState("pos");
  const [companyId, setCompanyId] = useState(() => getInitialStoredNumber(STORAGE_KEYS.companyId, 1));
  const [locationId, setLocationId] = useState(() => getInitialStoredNumber(STORAGE_KEYS.locationId, 1));
  const [locationOptions, setLocationOptions] = useState([]);
  const [loadingLocations, setLoadingLocations] = useState(false);

  const apis = useMemo(
    () => ({
      inv: createApi(API_BASES.inv),
      pos: createApi(API_BASES.pos),
      sales: createApi(API_BASES.sales),
    }),
    []
  );

  const safeCompanyId = toNumber(companyId, 1);
  const safeLocationId = toNumber(locationId, 1);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    window.localStorage.setItem(STORAGE_KEYS.companyId, String(safeCompanyId));
  }, [safeCompanyId]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    window.localStorage.setItem(STORAGE_KEYS.locationId, String(safeLocationId));
  }, [safeLocationId]);

  useEffect(() => {
    let active = true;

    const loadLocations = async () => {
      setLoadingLocations(true);

      try {
        const response = await apis.inv.get(`/api/Location/company/${safeCompanyId}`);
        if (!active) {
          return;
        }

        const normalized = normalizeLocationOptions(response);
        setLocationOptions(normalized);

        if (!normalized.length) {
          return;
        }

        setLocationId((prevLocationId) => {
          const currentLocationId = toNumber(prevLocationId, 0);
          const hasCurrentLocation = normalized.some((item) => item.value === currentLocationId);

          if (hasCurrentLocation) {
            return prevLocationId;
          }

          return normalized[0].value;
        });
      } catch {
        if (active) {
          setLocationOptions([]);
        }
      } finally {
        if (active) {
          setLoadingLocations(false);
        }
      }
    };

    loadLocations();

    return () => {
      active = false;
    };
  }, [apis.inv, safeCompanyId]);

  const selectedLocationName = useMemo(() => {
    const selected = locationOptions.find((option) => option.value === safeLocationId);
    if (!selected?.label) {
      return "";
    }

    return String(selected.label).split(" - ")[0].trim();
  }, [locationOptions, safeLocationId]);

  return (
    <>
      <style>{css}</style>
      <div style={{ display: "flex", minHeight: "100vh" }}>
        <aside
          style={{
            width: 250,
            background: G.sidebar,
            borderRight: `1px solid ${G.border}`,
            display: "flex",
            flexDirection: "column",
            position: "fixed",
            top: 0,
            bottom: 0,
            padding: "20px 12px",
          }}
        >
          <div style={{ color: G.accent, fontWeight: 700, fontSize: 20, marginBottom: 8 }}>ISW-312 APP</div>
          <div style={{ color: G.muted, fontSize: 12, marginBottom: 18 }}>
            Empresa {safeCompanyId} | {selectedLocationName ? `Sucursal ${selectedLocationName} (${safeLocationId})` : `Sucursal ${safeLocationId}`}
          </div>

          <div style={{ color: G.muted, fontSize: 11, marginBottom: 8 }}>MODULOS</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {MODULES.map((module) => (
              <Btn
                key={module.id}
                variant={activeModule === module.id ? "primary" : "ghost"}
                onClick={() => setActiveModule(module.id)}
                style={activeModule === module.id ? { textAlign: "left" } : { textAlign: "left", border: `1px solid ${G.border}` }}
              >
                {module.label}
              </Btn>
            ))}
          </div>

          <div style={{ marginTop: "auto", color: G.muted, fontSize: 11 }}>
            APIs por entorno (.env)
            {loadingLocations && <div style={{ marginTop: 4 }}>Cargando sucursales...</div>}
          </div>
        </aside>

        <main style={{ flex: 1, marginLeft: 250, padding: "24px 28px" }}>
          {activeModule === "inventory" ? (
            <InventoryModule apis={apis} companyId={safeCompanyId} onCompanyChange={(id) => setCompanyId(Number(id) || 1)} />
          ) : (
            <PosModule
              apis={apis}
              companyId={safeCompanyId}
              locationId={safeLocationId}
              locationOptions={locationOptions}
              loadingLocations={loadingLocations}
              onLocationChange={(location) => setLocationId(toNumber(location, safeLocationId))}
            />
          )}
        </main>
      </div>
    </>
  );
}
