
import { G } from "../theme";

export const Btn = ({ children, onClick, variant = "primary", style = {} }) => {
  const styles = {
    primary: { background: G.accent, color: "#000" },
    outline: { background: "transparent", color: G.accent, border: `1px solid ${G.accent}44` },
    danger: { background: G.danger + "22", color: G.danger, border: `1px solid ${G.danger}44` },
    ghost: { background: "transparent", color: G.muted }
  };
  return (
    <button onClick={onClick} style={{ 
      padding: "8px 16px", borderRadius: "8px", border: "none", cursor: "pointer",
      fontWeight: 600, fontSize: "13px", transition: "0.2s", ...styles[variant], ...style 
    }}>{children}</button>
  );
};

export const Card = ({ children, style = {} }) => (
  <div style={{ background: G.card, border: `1px solid ${G.border}`, borderRadius: "12px", padding: "20px", ...style }}>{children}</div>
);

// ELIMINA LA CEGUERA DE ID: Convierte automáticamente a números para el backend
export const Field = ({ label, value, onChange, options, type = "text", placeholder }) => (
  <div style={{ marginBottom: "16px" }}>
    <label style={{ display: "block", fontSize: "11px", color: G.muted, marginBottom: "6px", textTransform: "uppercase" }}>{label}</label>
    {options ? (
      <select value={value || ""} onChange={e => onChange(isNaN(e.target.value) ? e.target.value : Number(e.target.value))}
        style={{ width: "100%", padding: "10px", background: G.bg, color: G.text, border: `1px solid ${G.border}`, borderRadius: "6px" }}>
        <option value="">-- Seleccionar --</option>
        {options.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
    ) : (
      <input type={type} value={value ?? ""} placeholder={placeholder} 
        onChange={e => onChange(type === "number" ? Number(e.target.value) : e.target.value)}
        style={{ width: "100%", padding: "10px", background: G.bg, color: G.text, border: `1px solid ${G.border}`, borderRadius: "6px" }} />
    )}
  </div>
);

export const Modal = ({ title, children, onClose }) => (
  <div style={{ position: "fixed", inset: 0, background: "#000c", zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center" }}>
    <Card style={{ width: "450px", position: "relative" }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "20px" }}>
        <h3 style={{ margin: 0 }}>{title}</h3>
        <Btn variant="ghost" onClick={onClose}>✕</Btn>
      </div>
      {children}
    </Card>
  </div>
);