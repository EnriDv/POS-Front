import { Card, EmptyState } from "../../components";
import { G } from "../../theme";

const toDateText = (value) => {
  if (!value) {
    return "-";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return date.toLocaleString("es-DO");
};

export default function OrdersHistoryView({ history }) {
  return (
    <div>
      <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 6 }}>Ordenes Completadas y Canceladas</h2>
      <p style={{ color: G.muted, fontSize: 13, marginBottom: 16 }}>
        Historial operativo para tickets y comandas procesadas.
      </p>

      <Card>
        {!history.length ? (
          <EmptyState text="Todavia no hay ordenes finalizadas" />
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Tipo</th>
                  <th>Referencia</th>
                  <th>Estado</th>
                  <th>Monto</th>
                  <th>Notas</th>
                </tr>
              </thead>
              <tbody>
                {history.map((entry) => (
                  <tr key={entry._id}>
                    <td>{toDateText(entry.createdAt)}</td>
                    <td>{entry.type}</td>
                    <td>{entry.reference}</td>
                    <td>
                      <span
                        style={{
                          borderRadius: 999,
                          padding: "3px 8px",
                          fontSize: 11,
                          fontWeight: 700,
                          color: String(entry.status).includes("CANCEL") ? G.danger : G.accent,
                          background: String(entry.status).includes("CANCEL") ? `${G.danger}22` : `${G.accent}22`,
                          border: `1px solid ${String(entry.status).includes("CANCEL") ? `${G.danger}55` : `${G.accent}55`}`,
                        }}
                      >
                        {entry.status}
                      </span>
                    </td>
                    <td>${Number(entry.amount ?? 0).toFixed(2)}</td>
                    <td>{entry.notes || "-"}</td>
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
