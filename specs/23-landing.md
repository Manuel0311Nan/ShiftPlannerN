# 23 · Landing pública (`/`)

## Objetivo

Presentar EonLab y llevar a registro o login.

## Contenido actual

Hero con marca y llamadas a la acción ("Crear mi empresa" → `/register`,
"Iniciar sesión" → `/login`), secciones de propuesta de valor y una sección
por roles ("Cada uno entra y ve lo suyo"). Identidad visual en `DESIGN.md`,
`eonlab-brand.css` y logos `public/eonlab-*.svg`. Vercel Analytics activo.

## Criterios de aceptación *(e2e `landing.spec.ts`)*

- **CA-01** Un anónimo ve la marca y ambas llamadas a la acción.
- **CA-02** "Crear mi empresa" lleva a `/register`.
- **CA-03** "Iniciar sesión" lleva a `/login`.

## Pendiente

- Página de precios (depende de [30](30-billing.md)).
- Aviso legal, privacidad y cookies (necesarios antes de vender en la UE).
- Metadatos SEO / Open Graph.
