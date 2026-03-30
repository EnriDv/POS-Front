import { Btn, Card, EmptyState, Field } from "../../components";
import { G } from "../../theme";

const canCloseCommand = (command) => {
  const items = Array.isArray(command?.items) ? command.items : [];
  if (!items.length) {
    return true;
  }

  return items.every((item) => {
    const status = String(item?.status || "PENDING").toUpperCase();
    return status === "READY" || status === "CANCELLED";
  });
};

export default function CommandsView({
  stations,
  selectedStationId,
  commands,
  loading,
  onStationChange,
  onRefresh,
  onUpdateCommandStatus,
  onUpdateCommandItemStatus,
}) {
  return (
    <div>
      <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 6 }}>Gestion de Comandas</h2>
      <p style={{ color: G.muted, marginBottom: 14, fontSize: 13 }}>
        Cambia estado de comandas completas y de cada item individual incluso despues de preparadas.
      </p>

      <Card style={{ marginBottom: 12 }}>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(220px, 320px) auto", gap: 10, alignItems: "end" }}>
          <Field
            label="Estacion"
            value={selectedStationId}
            options={stations.map((item) => ({ value: item.value, label: item.label }))}
            onChange={onStationChange}
          />

          <div>
            <Btn variant="outline" onClick={onRefresh} disabled={loading}>
              {loading ? "Actualizando..." : "Actualizar comandas"}
            </Btn>
          </div>
        </div>
      </Card>

      {!commands.length ? (
        <Card>
          <EmptyState text="No hay comandas activas para esta estacion" />
        </Card>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 12 }}>
          {commands.map((command) => {
            const commandCanBeReady = canCloseCommand(command);

            return (
              <Card key={command.id}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <div>
                    <div style={{ fontWeight: 700 }}>Comanda {command.id}</div>
                    <div style={{ color: G.muted, fontSize: 12 }}>Ticket {command.ticketId ?? "-"}</div>
                  </div>
                  <span
                    style={{
                      borderRadius: 999,
                      padding: "3px 8px",
                      fontWeight: 700,
                      fontSize: 11,
                      color: String(command.status || "").includes("CANCEL") ? G.danger : G.accent,
                      background: String(command.status || "").includes("CANCEL") ? `${G.danger}22` : `${G.accent}22`,
                      border: `1px solid ${String(command.status || "").includes("CANCEL") ? `${G.danger}55` : `${G.accent}55`}`,
                    }}
                  >
                    {command.status || "PENDING"}
                  </span>
                </div>

                <div style={{ marginBottom: 10, display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <Btn variant="outline" onClick={() => onUpdateCommandStatus(command, "IN_PROGRESS")}>En progreso</Btn>
                  <Btn
                    variant="outline"
                    disabled={!commandCanBeReady}
                    onClick={() => onUpdateCommandStatus(command, "READY")}
                  >
                    Lista
                  </Btn>
                  <Btn variant="danger" onClick={() => onUpdateCommandStatus(command, "CANCELLED")}>Cancelar</Btn>
                </div>

                {!commandCanBeReady && (
                  <div style={{ marginBottom: 8, color: G.warn, fontSize: 11 }}>
                    Esta comanda no puede marcarse como lista hasta completar o cancelar todos sus items.
                  </div>
                )}

                <div style={{ borderTop: `1px solid ${G.border}`, paddingTop: 8 }}>
                  {(command.items || []).map((item, index) => {
                    const itemId = item.id ?? item.itemId ?? item.ticketItemId;
                    const canUpdate = Number.isFinite(Number(itemId));

                    return (
                      <div key={itemId ?? index} style={{ padding: "8px 0", borderBottom: `1px solid ${G.border}77` }}>
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                          <div>
                            <strong>{item.productName || `Producto ${item.productId}`}</strong>
                            <div style={{ color: G.muted, fontSize: 12 }}>Cantidad: {item.quantity}</div>
                          </div>
                          <div style={{ color: G.warn, fontSize: 12 }}>{item.status || "PENDING"}</div>
                        </div>

                        <div style={{ marginTop: 6, display: "flex", gap: 6, flexWrap: "wrap" }}>
                          <Btn
                            variant="outline"
                            style={{ padding: "4px 8px", fontSize: 12 }}
                            disabled={!canUpdate}
                            onClick={() => onUpdateCommandItemStatus(command, item, "PREPARING")}
                          >
                            Item preparando
                          </Btn>
                          <Btn
                            variant="outline"
                            style={{ padding: "4px 8px", fontSize: 12 }}
                            disabled={!canUpdate}
                            onClick={() => onUpdateCommandItemStatus(command, item, "READY")}
                          >
                            Item listo
                          </Btn>
                          <Btn
                            variant="danger"
                            style={{ padding: "4px 8px", fontSize: 12 }}
                            disabled={!canUpdate}
                            onClick={() => onUpdateCommandItemStatus(command, item, "CANCELLED")}
                          >
                            Cancelar item
                          </Btn>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
