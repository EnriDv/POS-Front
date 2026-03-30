import { useEffect, useMemo, useState } from "react";
import { Btn, Card, EmptyState, Field } from "../../components";
import { G } from "../../theme";

const SERVICE_TYPES = [
  { value: "DINE_IN", label: "Salon" },
  { value: "TAKEAWAY", label: "Para llevar" },
  { value: "DELIVERY", label: "Delivery" },
];

const PAYMENT_TYPES = [
  { value: "CASH", label: "Efectivo" },
  { value: "QR", label: "QR" },
  { value: "CARD", label: "Tarjeta" },
];

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const toMoney = (value) => `$${Number(value ?? 0).toFixed(2)}`;

const ensureArray = (value) => (Array.isArray(value) ? value : []);
const normalizedStatus = (value, fallback = "") => String(value || fallback).toUpperCase();
const isCancelledStatus = (status) => normalizedStatus(status).includes("CANCEL");

const resolveTicketTotalAmount = (ticket) => {
  const items = ensureArray(ticket?.items);
  if (!items.length) {
    return toNumber(ticket?.totalAmount, 0);
  }

  const subtotal = items.reduce((sum, item) => {
    if (isCancelledStatus(item?.status)) {
      return sum;
    }

    const unitPrice = toNumber(item?.unitPrice ?? item?.price, 0);
    const quantity = toNumber(item?.quantity, 0);
    const lineSubtotal = toNumber(item?.subtotal, unitPrice * quantity);
    return sum + lineSubtotal;
  }, 0);

  const taxRate = toNumber(ticket?.taxRate, 0);
  return Number((subtotal * (1 + taxRate / 100)).toFixed(2));
};

const buildTableOptions = (tickets) => {
  const generated = Array.from({ length: 20 }, (_, index) => `Mesa ${index + 1}`);
  const activeTableCodes = tickets.map((ticket) => String(ticket.tableCode || "").trim()).filter(Boolean);

  const uniqueCodes = Array.from(new Set([...generated, ...activeTableCodes]));
  const occupiedSet = new Set(activeTableCodes.map((code) => code.toLowerCase()));

  return uniqueCodes.map((code) => ({
    value: code,
    label: occupiedSet.has(code.toLowerCase()) ? `${code} (ocupada)` : code,
  }));
};

export default function TicketsView({
  tickets,
  selectedTicket,
  waiters,
  products,
  stations,
  productStations,
  locationId,
  loading,
  onSelectTicket,
  onCreateTicket,
  onAddItem,
  onRemoveItem,
  onSendCommand,
  onCheckout,
  onCancelTicket,
  checkoutAllowed,
  checkoutHint,
}) {
  const [busyAction, setBusyAction] = useState("");
  const [selectedStationId, setSelectedStationId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [formMessage, setFormMessage] = useState("");

  const [ticketForm, setTicketForm] = useState({
    tableCode: "",
    serviceType: "DINE_IN",
    vendorId: "",
    notes: "",
  });

  const [itemForm, setItemForm] = useState({
    productId: "",
    quantity: 1,
    notes: "",
  });

  useEffect(() => {
    if (!selectedStationId && stations.length) {
      setSelectedStationId(stations[0].value);
    }
  }, [stations, selectedStationId]);

  const waiterOptions = useMemo(
    () =>
      waiters.map((item, index) => {
        const value = toNumber(item.id ?? item.vendorId ?? index + 1, index + 1);
        return { value, label: item.name ?? `Mesero ${value}` };
      }),
    [waiters]
  );

  const productOptions = useMemo(
    () =>
      products.map((item, index) => {
        const value = toNumber(item.id ?? item.productId ?? index + 1, index + 1);
        return {
          value,
          label: `${item.name ?? item.sku ?? `Producto ${value}`} (${toMoney(item.price)})`,
        };
      }),
    [products]
  );

  const stationOptions = useMemo(() => stations.map((item) => ({ value: item.value, label: item.label })), [stations]);

  const tableOptions = useMemo(() => buildTableOptions(tickets), [tickets]);

  const selectedProduct = useMemo(
    () => products.find((item) => toNumber(item.id ?? item.productId, 0) === toNumber(itemForm.productId, -1)),
    [itemForm.productId, products]
  );

  const selectedProductPrice = toNumber(selectedProduct?.price, 0);
  const selectedProductId = toNumber(selectedProduct?.id ?? selectedProduct?.productId, 0);

  const stationByProduct = useMemo(() => {
    const map = new Map();

    for (const row of productStations) {
      const productId = toNumber(row.productId, 0);
      const stationId = toNumber(row.stationId, 0);
      if (productId > 0 && stationId > 0) {
        map.set(productId, stationId);
      }
    }

    return map;
  }, [productStations]);

  const selectedProductStationLabel = useMemo(() => {
    const mappedStation = stationByProduct.get(selectedProductId);
    if (!mappedStation) {
      return "Sin estacion asignada (usara fallback)";
    }

    const station = stations.find((item) => toNumber(item.value, 0) === mappedStation);
    return station?.label ?? `Estacion ${mappedStation}`;
  }, [selectedProductId, stationByProduct, stations]);

  useEffect(() => {
    if (ticketForm.serviceType !== "DINE_IN") {
      if (ticketForm.tableCode) {
        setTicketForm((prev) => ({ ...prev, tableCode: "" }));
      }
      return;
    }

    if (!ticketForm.tableCode && tableOptions.length) {
      setTicketForm((prev) => ({ ...prev, tableCode: tableOptions[0].value }));
    }
  }, [tableOptions, ticketForm.serviceType, ticketForm.tableCode]);

  const runBusyAction = async (name, task) => {
    setBusyAction(name);
    try {
      await task();
    } finally {
      setBusyAction("");
    }
  };

  const createTicket = () =>
    runBusyAction("create-ticket", async () => {
      if (ticketForm.serviceType === "DINE_IN" && !ticketForm.tableCode) {
        setFormMessage("Selecciona una mesa para abrir ticket de salon");
        return;
      }

      setFormMessage("");

      await onCreateTicket({
        locationId: toNumber(locationId, 1),
        tableCode: ticketForm.serviceType === "DINE_IN" ? ticketForm.tableCode || null : null,
        serviceType: ticketForm.serviceType,
        vendorId: ticketForm.vendorId ? toNumber(ticketForm.vendorId) : null,
        notes: ticketForm.notes || null,
      });

      setTicketForm({ tableCode: "", serviceType: "DINE_IN", vendorId: "", notes: "" });
    });

  const addItem = () =>
    runBusyAction("add-item", async () => {
      if (!selectedTicket?.id || !itemForm.productId) {
        return;
      }

      await onAddItem(selectedTicket.id, {
        productId: toNumber(itemForm.productId),
        quantity: toNumber(itemForm.quantity, 1),
        unitPrice: selectedProductPrice,
        notes: itemForm.notes || null,
      });

      setItemForm((prev) => ({ ...prev, quantity: 1, notes: "" }));
    });

  const sendToKitchen = () =>
    runBusyAction("send-command", async () => {
      if (!selectedTicket?.id) {
        return;
      }

      await onSendCommand(selectedTicket, toNumber(selectedStationId, 0) || null);
    });

  const checkout = () =>
    runBusyAction("checkout", async () => {
      if (!selectedTicket?.id) {
        return;
      }

      await onCheckout(selectedTicket, paymentMethod);
    });

  const cancelTicket = () =>
    runBusyAction("cancel-ticket", async () => {
      if (!selectedTicket?.id) {
        return;
      }

      await onCancelTicket(selectedTicket);
    });

  return (
    <div>
      <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 6 }}>Tickets y Consumo</h2>
      <p style={{ color: G.muted, marginBottom: 16, fontSize: 13 }}>
        Crea tickets, agrega o quita items, envia comandas y procesa cobros.
      </p>

      <Card style={{ marginBottom: 12 }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
            gap: 10,
            alignItems: "end",
          }}
        >
          {ticketForm.serviceType === "DINE_IN" ? (
            <Field
              label="Mesa"
              value={ticketForm.tableCode}
              options={tableOptions}
              onChange={(value) => setTicketForm((prev) => ({ ...prev, tableCode: value }))}
            />
          ) : (
            <Field label="Mesa" value="No aplica" onChange={() => {}} />
          )}

          <Field
            label="Tipo de servicio"
            value={ticketForm.serviceType}
            options={SERVICE_TYPES}
            onChange={(value) => setTicketForm((prev) => ({ ...prev, serviceType: value }))}
          />

          <Field
            label="Mesero"
            value={ticketForm.vendorId}
            options={waiterOptions}
            onChange={(value) => setTicketForm((prev) => ({ ...prev, vendorId: value }))}
          />

          <Field
            label="Notas"
            value={ticketForm.notes}
            onChange={(value) => setTicketForm((prev) => ({ ...prev, notes: value }))}
          />

          <div>
            <Btn disabled={busyAction === "create-ticket" || loading} onClick={createTicket}>
              {busyAction === "create-ticket" ? "Creando..." : "Crear ticket"}
            </Btn>
          </div>
        </div>

        {formMessage && <div style={{ marginTop: 8, fontSize: 12, color: G.danger }}>{formMessage}</div>}
      </Card>

      <div style={{ display: "grid", gridTemplateColumns: "280px 1fr", gap: 12 }}>
        <Card style={{ padding: 12 }}>
          <div style={{ marginBottom: 8, fontWeight: 600 }}>Tickets Activos</div>
          {!tickets.length ? (
            <EmptyState text="No hay tickets abiertos" />
          ) : (
            tickets.map((ticket) => (
              <div
                key={ticket.id}
                onClick={() => onSelectTicket(ticket.id)}
                style={{
                  padding: "10px 10px",
                  borderBottom: `1px solid ${G.border}`,
                  cursor: "pointer",
                  borderRadius: 8,
                  marginBottom: 4,
                  background: selectedTicket?.id === ticket.id ? `${G.accent}22` : "transparent",
                }}
              >
                <div style={{ fontWeight: 700 }}>{ticket.tableCode || `Ticket ${ticket.id}`}</div>
                <div style={{ color: G.muted, fontSize: 12 }}>{toMoney(resolveTicketTotalAmount(ticket))}</div>
              </div>
            ))
          )}
        </Card>

        <Card>
          {!selectedTicket ? (
            <EmptyState text="Selecciona un ticket para editar" />
          ) : (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <div>
                  <div style={{ fontSize: 18, fontWeight: 700 }}>{selectedTicket.tableCode || `Ticket ${selectedTicket.id}`}</div>
                  <div style={{ color: G.muted, fontSize: 12 }}>Total: {toMoney(resolveTicketTotalAmount(selectedTicket))}</div>
                </div>
                <Btn variant="danger" onClick={cancelTicket} disabled={busyAction === "cancel-ticket"}>
                  {busyAction === "cancel-ticket" ? "Cancelando..." : "Cancelar ticket"}
                </Btn>
              </div>

              {!selectedTicket.items?.length ? (
                <EmptyState text="Este ticket no tiene items" />
              ) : (
                <div style={{ overflowX: "auto", marginBottom: 12 }}>
                  <table>
                    <thead>
                      <tr>
                        <th>Producto</th>
                        <th>Cantidad</th>
                        <th>Unitario</th>
                        <th>Subtotal</th>
                        <th>Estado</th>
                        <th>Accion</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedTicket.items.map((item, index) => {
                        const unitPrice = toNumber(item.unitPrice ?? item.price, 0);
                        const subtotal = toNumber(item.subtotal, unitPrice * toNumber(item.quantity, 0));

                        return (
                          <tr key={item.id ?? item.ticketItemId ?? index}>
                            <td>{item.productName || `Producto ${item.productId}`}</td>
                            <td>{item.quantity}</td>
                            <td>{toMoney(unitPrice)}</td>
                            <td>{toMoney(subtotal)}</td>
                            <td>{item.status || "PENDING"}</td>
                            <td>
                              <Btn
                                variant="outline"
                                style={{ padding: "4px 8px", fontSize: 12 }}
                                disabled={busyAction === "remove-item"}
                                onClick={() =>
                                  runBusyAction("remove-item", async () => {
                                    await onRemoveItem(selectedTicket, item);
                                  })
                                }
                              >
                                Quitar
                              </Btn>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div style={{ borderTop: `1px solid ${G.border}`, paddingTop: 12 }}>
                <div style={{ fontWeight: 600, marginBottom: 8 }}>Agregar item al ticket</div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                    gap: 8,
                    alignItems: "end",
                  }}
                >
                  <Field
                    label="Producto"
                    value={itemForm.productId}
                    options={productOptions}
                    onChange={(value) => setItemForm((prev) => ({ ...prev, productId: value }))}
                  />

                  <Field
                    label="Cantidad"
                    type="number"
                    value={itemForm.quantity}
                    onChange={(value) => setItemForm((prev) => ({ ...prev, quantity: value }))}
                  />

                  <Field
                    label="Notas"
                    value={itemForm.notes}
                    onChange={(value) => setItemForm((prev) => ({ ...prev, notes: value }))}
                  />

                  <div>
                    <div style={{ fontSize: 11, color: G.muted, marginBottom: 6 }}>Precio aplicado</div>
                    <div style={{ fontWeight: 700 }}>{toMoney(selectedProductPrice)}</div>
                  </div>

                  <div>
                    <Btn disabled={busyAction === "add-item"} onClick={addItem}>
                      {busyAction === "add-item" ? "Agregando..." : "Agregar"}
                    </Btn>
                  </div>
                </div>

                <div style={{ marginTop: 8, fontSize: 11, color: G.muted }}>
                  Estacion detectada para el producto: {selectedProductStationLabel}
                </div>
              </div>

              <div style={{ marginTop: 14, borderTop: `1px solid ${G.border}`, paddingTop: 12 }}>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                    gap: 8,
                    alignItems: "end",
                  }}
                >
                  <Field
                    label="Estacion fallback"
                    value={selectedStationId}
                    options={stationOptions}
                    onChange={(value) => setSelectedStationId(value)}
                  />

                  <Field
                    label="Metodo de pago"
                    value={paymentMethod}
                    options={PAYMENT_TYPES}
                    onChange={(value) => setPaymentMethod(value)}
                  />

                  <div style={{ display: "flex", gap: 8 }}>
                    <Btn variant="outline" disabled={busyAction === "send-command"} onClick={sendToKitchen}>
                      {busyAction === "send-command" ? "Enviando..." : "Enviar comanda"}
                    </Btn>
                    <Btn disabled={busyAction === "checkout" || !checkoutAllowed} onClick={checkout}>
                      {busyAction === "checkout" ? "Cobrando..." : "Cobrar"}
                    </Btn>
                  </div>
                </div>

                <div style={{ marginTop: 8, fontSize: 11, color: G.muted }}>
                  El sistema intenta enrutar cada item a su estacion automaticamente usando ProductStation.
                </div>
                {!checkoutAllowed && (
                  <div style={{ marginTop: 4, fontSize: 11, color: G.warn }}>
                    Cobro bloqueado: {checkoutHint || "completa el flujo de comanda primero"}.
                  </div>
                )}
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
