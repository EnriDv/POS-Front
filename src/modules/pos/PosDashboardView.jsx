import { Card, EmptyState } from "../../components";
import { G } from "../../theme";

const METRIC_CARDS = [
  { key: "totalOrders", label: "Pedidos Totales", color: G.accent },
  { key: "activeTickets", label: "Tickets Activos", color: G.warn },
  { key: "completedOrders", label: "Completados", color: G.accent },
  { key: "cancelledOrders", label: "Cancelados", color: G.danger },
  { key: "activeCommands", label: "Comandas Activas", color: G.text },
];

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const ensureArray = (value) => (Array.isArray(value) ? value : []);
const isCancelledStatus = (status) => String(status || "").toUpperCase().includes("CANCEL");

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

export default function PosDashboardView({ metrics, tickets, commands }) {
  const maxValue = Math.max(...METRIC_CARDS.map((item) => Number(metrics[item.key] ?? 0)), 1);

  return (
    <div>
      <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 6 }}>Dashboard de Pedidos</h2>
      <p style={{ color: G.muted, marginBottom: 20, fontSize: 13 }}>
        Resumen operativo de tickets, comandas, completados y cancelaciones.
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10, marginBottom: 14 }}>
        {METRIC_CARDS.map((card) => (
          <Card key={card.key}>
            <div style={{ color: G.muted, fontSize: 11 }}>{card.label}</div>
            <div style={{ fontSize: 30, fontWeight: 700, color: card.color }}>{Number(metrics[card.key] ?? 0)}</div>
          </Card>
        ))}
      </div>

      <Card style={{ marginBottom: 14 }}>
        <div style={{ marginBottom: 12, fontWeight: 600 }}>Distribucion de estados</div>
        <div style={{ display: "flex", gap: 10, alignItems: "end", flexWrap: "wrap" }}>
          {METRIC_CARDS.slice(1, 4).map((card) => {
            const value = Number(metrics[card.key] ?? 0);
            const width = Math.max(80, Math.round((value / maxValue) * 280));

            return (
              <div key={card.key} style={{ minWidth: 200 }}>
                <div style={{ fontSize: 11, color: G.muted, marginBottom: 4 }}>{card.label}</div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <div style={{ width, maxWidth: "100%", height: 16, borderRadius: 999, background: `${card.color}AA` }} />
                  <strong>{value}</strong>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 12 }}>
        <Card>
          <div style={{ marginBottom: 10, fontWeight: 600 }}>Tickets activos</div>
          {!tickets.length ? (
            <EmptyState text="No hay tickets abiertos" />
          ) : (
            <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {tickets.slice(0, 8).map((ticket) => (
                <li key={ticket.id} style={{ padding: "8px 0", borderBottom: `1px solid ${G.border}` }}>
                  <strong>{ticket.tableCode || `Ticket ${ticket.id}`}</strong>
                  <div style={{ color: G.muted, fontSize: 12 }}>${resolveTicketTotalAmount(ticket).toFixed(2)}</div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <div style={{ marginBottom: 10, fontWeight: 600 }}>Comandas activas</div>
          {!commands.length ? (
            <EmptyState text="No hay comandas activas" />
          ) : (
            <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {commands.slice(0, 8).map((command) => (
                <li key={command.id} style={{ padding: "8px 0", borderBottom: `1px solid ${G.border}` }}>
                  <strong>Comanda {command.id}</strong>
                  <div style={{ color: G.muted, fontSize: 12 }}>{command.status || "PENDING"}</div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
