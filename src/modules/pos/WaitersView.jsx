import { useState } from "react";
import { Btn, Card, EmptyState, Field } from "../../components";
import { G } from "../../theme";

export default function WaitersView({ waiters, loading, onCreate, onDelete }) {
  const [form, setForm] = useState({ name: "", email: "", phone: "" });

  const submit = async () => {
    if (!form.name.trim()) {
      return;
    }

    await onCreate({
      name: form.name.trim(),
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      isWaiter: true,
    });

    setForm({ name: "", email: "", phone: "" });
  };

  return (
    <div>
      <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 6 }}>Gestion de Meseros</h2>
      <p style={{ color: G.muted, fontSize: 13, marginBottom: 16 }}>
        Crea y administra meseros desde Vendor con isWaiter=true.
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(260px, 380px) 1fr", gap: 12 }}>
        <Card>
          <Field label="Nombre" value={form.name} onChange={(value) => setForm((prev) => ({ ...prev, name: value }))} />
          <Field label="Email" value={form.email} onChange={(value) => setForm((prev) => ({ ...prev, email: value }))} />
          <Field label="Telefono" value={form.phone} onChange={(value) => setForm((prev) => ({ ...prev, phone: value }))} />
          <Btn onClick={submit}>Crear mesero</Btn>
        </Card>

        <Card>
          {loading ? (
            <div style={{ color: G.muted }}>Cargando meseros...</div>
          ) : !waiters.length ? (
            <EmptyState text="No hay meseros registrados" />
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table>
                <thead>
                  <tr>
                    <th>Nombre</th>
                    <th>Email</th>
                    <th>Telefono</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {waiters.map((waiter) => (
                    <tr key={waiter.id ?? waiter.vendorId}>
                      <td>{waiter.name}</td>
                      <td>{waiter.email || "-"}</td>
                      <td>{waiter.phone || "-"}</td>
                      <td>
                        <Btn
                          variant="danger"
                          style={{ padding: "4px 10px", fontSize: 12 }}
                          onClick={() => onDelete(waiter.id ?? waiter.vendorId)}
                        >
                          Eliminar
                        </Btn>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
