import { useEffect, useMemo, useState } from "react";
import { Btn, CrudView } from "../../components";
import { G } from "../../theme";

const CATALOG_TABS = [
  { id: "products", label: "Productos" },
  { id: "categories", label: "Categorias" },
  { id: "warehouses", label: "Almacenes" },
];

export default function InventoryCatalogView({ apis, companyId }) {
  const [activeTab, setActiveTab] = useState("products");
  const [categoryOptions, setCategoryOptions] = useState([]);

  useEffect(() => {
    let active = true;

    const loadCategoryOptions = async () => {
      try {
        const categories = await apis.inv.get(`/api/Category/company/${companyId}`);
        if (!active) {
          return;
        }

        const options = (Array.isArray(categories) ? categories : []).map((item, index) => {
          const value = Number(item.id ?? item.categoryId ?? index + 1);
          return {
            value,
            label: item.name ?? item.code ?? `Categoria ${value}`,
          };
        });

        setCategoryOptions(options);
      } catch {
        if (active) {
          setCategoryOptions([]);
        }
      }
    };

    loadCategoryOptions();

    return () => {
      active = false;
    };
  }, [apis, companyId]);

  const productCrud = useMemo(
    () => ({
      title: "Productos",
      load: () => apis.inv.get(`/api/Product/company/${companyId}`),
      create: (body) => apis.inv.post(`/api/Product/company/${companyId}`, body),
      update: (id, body) => apis.inv.put(`/api/Product/company/${companyId}/${id}`, body),
      del: (id) => apis.inv.del(`/api/Product/company/${companyId}/${id}`),
      columns: [
        { key: "sku", label: "SKU" },
        { key: "name", label: "Nombre" },
        {
          key: "price",
          label: "Precio",
          render: (row) => `$${Number(row.price ?? 0).toFixed(2)}`,
        },
        { key: "categoryName", label: "Categoria", render: (row) => row.categoryName ?? row.categoryId ?? "-" },
      ],
      fields: [
        { key: "name", label: "Nombre" },
        { key: "sku", label: "SKU" },
        { key: "description", label: "Descripcion" },
        { key: "categoryId", label: "Categoria", options: categoryOptions },
        { key: "price", label: "Precio", type: "number" },
        { key: "cost", label: "Costo", type: "number" },
      ],
    }),
    [apis, companyId, categoryOptions]
  );

  const categoryCrud = useMemo(
    () => ({
      title: "Categorias",
      load: () => apis.inv.get(`/api/Category/company/${companyId}`),
      create: (body) => apis.inv.post(`/api/Category/company/${companyId}`, body),
      columns: [
        { key: "name", label: "Nombre" },
        { key: "code", label: "Codigo" },
        { key: "description", label: "Descripcion" },
      ],
      fields: [
        { key: "name", label: "Nombre" },
        { key: "code", label: "Codigo" },
        { key: "description", label: "Descripcion" },
      ],
    }),
    [apis, companyId]
  );

  const warehouseCrud = useMemo(
    () => ({
      title: "Almacenes",
      load: () => apis.inv.get(`/api/Warehouse/company/${companyId}`),
      create: (body) => apis.inv.post(`/api/Warehouse/company/${companyId}`, body),
      columns: [
        { key: "name", label: "Nombre" },
        { key: "code", label: "Codigo" },
        { key: "locationId", label: "Sucursal" },
      ],
      fields: [
        { key: "name", label: "Nombre" },
        { key: "code", label: "Codigo" },
        { key: "description", label: "Descripcion" },
        { key: "locationId", label: "Sucursal ID", type: "number" },
      ],
    }),
    [apis, companyId]
  );

  const viewByTab = {
    products: <CrudView {...productCrud} />,
    categories: <CrudView {...categoryCrud} />,
    warehouses: <CrudView {...warehouseCrud} />,
  };

  return (
    <div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
        {CATALOG_TABS.map((tab) => (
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

      {viewByTab[activeTab]}
    </div>
  );
}
