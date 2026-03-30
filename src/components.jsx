import { useState, useEffect, useCallback } from "react";
import { G } from "./theme";

export const Btn = ({ children, onClick, variant = "primary", disabled, style: s = {} }) => {
  const v = {
    primary: { background: G.accent, color: "#000" },
    danger: { background: G.danger + "22", color: G.danger, border: `1px solid ${G.danger}44` },
    ghost: { background: "transparent", color: G.muted, border: `1px solid ${G.border}` },
    outline: { background: "transparent", color: G.accent, border: `1px solid ${G.accent}44` },
  };
  return <button onClick={onClick} disabled={disabled} style={{ ...v[variant], opacity: disabled ? 0.5 : 1, ...s }}>{children}</button>;
};

export const Card = ({ children, style: s = {} }) => (
  <div style={{ background: G.card, border: `1px solid ${G.border}`, borderRadius: 10, padding: 20, ...s }}>{children}</div>
);

export const Modal = ({ title, onClose, children }) => (
  <div style={{ position: "fixed", inset: 0, background: "#00000099", zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center" }} onClick={e => e.target === e.currentTarget && onClose()}>
    <div style={{ background: G.card, border: `1px solid ${G.border}`, borderRadius: 12, padding: 28, minWidth: 380, maxWidth: 560, width: "90%", maxHeight: "90vh", overflowY: "auto" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <span style={{ fontWeight: 600, fontSize: 16 }}>{title}</span>
        <Btn variant="ghost" onClick={onClose} style={{ padding: "4px 10px" }}>✕</Btn>
      </div>
      {children}
    </div>
  </div>
);

// MAGIA: Conversión automática a números para no romper el backend C#
export const Field = ({ label, value, onChange, type = "text", placeholder, options }) => {
  const handleChange = (val) => {
    if (val === "") { onChange(val); return; }
    // Si es number, convertimos. Si es un select y el valor es numérico, también.
    const isNum = type === "number" || (options && !isNaN(val));
    onChange(isNum ? Number(val) : val);
  };

  return (
    <div style={{ marginBottom: 14 }}>
      <label style={{ fontSize: 11, color: G.muted, marginBottom: 5, display: "block", textTransform: "uppercase", letterSpacing: ".06em" }}>{label}</label>
      {options ? (
        <select value={value || ""} onChange={e => handleChange(e.target.value)}>
          <option value="">— seleccionar —</option>
          {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      ) : (
        <input type={type} value={value ?? ""} placeholder={placeholder} onChange={e => handleChange(e.target.value)} />
      )}
    </div>
  );
};

export const Toast = ({ msg, type }) => msg ? (
  <div style={{ position: "fixed", bottom: 24, right: 24, background: type === "error" ? G.danger : G.accent, color: type === "error" ? "#fff" : "#000", padding: "10px 18px", borderRadius: 8, fontWeight: 600, fontSize: 13, zIndex: 200, boxShadow: "0 4px 20px #0008" }}>{msg}</div>
) : null;

export const EmptyState = ({ text }) => (
  <div style={{ textAlign: "center", padding: "60px 20px", color: G.muted, fontFamily: G.font, fontSize: 13 }}><div style={{ fontSize: 32, marginBottom: 10 }}>◌</div>{text}</div>
);

export const Loader = () => (
  <div style={{ textAlign: "center", padding: "60px 20px", color: G.accent }}><div style={{ fontSize: 24, display: "inline-block" }}>⏳</div></div>
);

export const CrudTable = ({ columns, data, onEdit, onDelete, loading, extra }) => {
  if (loading) return <Loader />;
  if (!data?.length) return <EmptyState text="No records found" />;
  return (
    <div style={{ overflowX: "auto" }}>
      <table>
        <thead><tr>{columns.map(c => <th key={c.key}>{c.label}</th>)}{(onEdit || onDelete || extra) && <th>Actions</th>}</tr></thead>
        <tbody>
          {data.map((row, i) => (
            <tr key={i}>
              {columns.map(c => <td key={c.key}>{c.render ? c.render(row) : String(row[c.key] ?? "—")}</td>)}
              {(onEdit || onDelete || extra) && (
                <td><div style={{ display: "flex", gap: 6 }}>{extra?.(row)}{onEdit && <Btn variant="outline" onClick={() => onEdit(row)} style={{ padding: "4px 10px", fontSize: 12 }}>Edit</Btn>}{onDelete && <Btn variant="danger" onClick={() => onDelete(row)} style={{ padding: "4px 10px", fontSize: 12 }}>Del</Btn>}</div></td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export const CrudView = ({ title, load, create, update, del, columns, fields, idKey = "id" }) => {
  const [data, setData] = useState([]); const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null); const [form, setForm] = useState({});
  const [toast, setToast] = useState(null);
  const toast$ = (msg, type = "success") => { setToast({ msg, type }); setTimeout(() => setToast(null), 3000); };

  const reload = useCallback(async () => {
    setLoading(true);
    try { setData(await load()); } catch { setData([]); }
    setLoading(false);
  }, [load]);

  useEffect(() => {
    let active = true;

    const initialLoad = async () => {
      try {
        const rows = await load();
        if (active) {
          setData(rows);
        }
      } catch {
        if (active) {
          setData([]);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    initialLoad();

    return () => {
      active = false;
    };
  }, [load]);

  const submit = async () => {
    try { modal.mode === "create" ? await create(form) : await update(modal.row[idKey], form); toast$("Guardado!"); setModal(null); reload(); } 
    catch(e) { toast$("Error al guardar", "error"); console.error(e); }
  };
  const handleDel = async (row) => {
    if (!confirm(`Delete record?`)) return;
    try { await del(row[idKey]); toast$("Deleted"); reload(); } catch { toast$("Error deleting", "error"); }
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <h2 style={{ fontSize: 20, fontWeight: 600 }}>{title}</h2>
        {create && <Btn onClick={() => { setForm({}); setModal({ mode: "create" }); }}>+ Nuevo</Btn>}
      </div>
      <Card><CrudTable loading={loading} data={data} columns={columns} onEdit={update ? (row) => { setForm({ ...row }); setModal({ mode: "edit", row }); } : undefined} onDelete={del ? handleDel : undefined} /></Card>
      {modal && (
        <Modal title={`${modal.mode === "create" ? "Crear" : "Editar"} ${title}`} onClose={() => setModal(null)}>
          {fields.map(f => <Field key={f.key} label={f.label} value={form[f.key]} placeholder={f.placeholder} type={f.type} options={f.options} onChange={v => setForm(p => ({ ...p, [f.key]: v }))} />)}
          <div style={{ display: "flex", gap: 10, marginTop: 6 }}><Btn onClick={submit}>Guardar</Btn><Btn variant="ghost" onClick={() => setModal(null)}>Cancelar</Btn></div>
        </Modal>
      )}
      {toast && <Toast msg={toast.msg} type={toast.type} />}
    </div>
  );
};