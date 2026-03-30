export const G = {
  bg: "#0d1117", sidebar: "#10161e", card: "#161b24", border: "#21293a",
  accent: "#00e5a0", danger: "#ff4757", warn: "#ffa502",
  text: "#e6edf3", muted: "#7d8590", surface: "#1c2333",
  font: "'DM Mono', 'Fira Code', monospace", sans: "'DM Sans', 'Segoe UI', sans-serif",
};

export const css = `
  @import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@300;400;500&family=DM+Sans:wght@300;400;500;600&display=swap');
  *{box-sizing:border-box;margin:0;padding:0}
  body{background:${G.bg};color:${G.text};font-family:${G.sans};min-height:100vh}
  ::-webkit-scrollbar{width:4px;height:4px}
  ::-webkit-scrollbar-track{background:${G.bg}}
  ::-webkit-scrollbar-thumb{background:${G.border};border-radius:2px}
  input,select,textarea{background:${G.bg};border:1px solid ${G.border};color:${G.text};border-radius:6px;padding:8px 12px;font-family:${G.font};font-size:13px;width:100%;outline:none;transition:.15s}
  input:focus,select:focus{border-color:${G.accent}}
  button{cursor:pointer;border:none;font-family:${G.sans};font-size:13px;font-weight:500;border-radius:6px;padding:7px 14px;transition:.15s}
  table{width:100%;border-collapse:collapse}
  th{text-align:left;padding:10px 14px;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.08em;color:${G.muted};border-bottom:1px solid ${G.border}}
  td{padding:10px 14px;font-size:13px;border-bottom:1px solid ${G.border}40;font-family:${G.font}}
  tr:hover td{background:${G.surface}50}
`;