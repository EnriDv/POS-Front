# React + Vite

## Configuracion por entorno

La aplicacion usa variables de entorno de Vite para URLs base de APIs:

- `VITE_INV_API_BASE`
- `VITE_POS_API_BASE`
- `VITE_SALES_API_BASE`

Se incluye `.env.example` con valores de referencia. Copia esos valores a tu `.env` local.

Adicionalmente, la seleccion de Empresa y Sucursal se guarda en `localStorage` para restaurarse automaticamente al recargar.

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
