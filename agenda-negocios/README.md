# Agenda Negocios

SaaS para administrar clientes, servicios y turnos con React, TypeScript y Supabase.

## Vista previa

**Panel de administración**

![Panel de administración](./public/image/image.png)

**Página pública del negocio**

![Página pública del negocio](./public/image/image2.jpeg)

## Variables de entorno

Copia `.env.example` a `.env.local` y completa los valores de tu proyecto antes
de ejecutar la aplicación. La URL y la clave publicable de Supabase se usan en
el navegador; la clave publicable no es un secreto y debe estar protegida por
las políticas RLS de la base de datos.

No guardes la clave `service_role` ni contraseñas de la base de datos en el
frontend o en archivos versionados. Configura `SUPABASE_SERVICE_ROLE_KEY` como
secreto de las Edge Functions de Supabase.

## Configuración de turnos

Si la base de datos ya existía antes de agregar profesionales, ejecuta
`supabase/appointment-professional.sql` una vez en el SQL Editor de Supabase.
Ese script agrega la columna `professional_id` y actualiza las políticas de
seguridad necesarias para crear turnos.

Para impedir turnos superpuestos del mismo cliente, ejecuta también
`supabase/appointment-client-overlap.sql` una vez en el SQL Editor.

## Página pública de cada negocio

Cada negocio tiene una página pública independiente en
`/publicidad/{public_slug}`. Por ejemplo, `/publicidad/mi-peluqueria`. El enlace se muestra en Configuración y puede
compartirse con clientes: no requiere iniciar sesión para consultar servicios
ni solicitar turnos.

Ejecuta `supabase/public-business.sql` en el SQL Editor de Supabase para
habilitar el acceso público a negocios, servicios, profesionales y solicitudes
de turnos. Vuelve a ejecutarlo al actualizarlo para aplicar sus cambios de
seguridad y validación.

Ejecuta también `supabase/availability-blocks.sql` para habilitar pausas y
bloqueos de agenda. En la agenda, usá **Bloquear horario** para cerrar una
franja de comida, descanso u otra indisponibilidad; esas franjas no aparecen
como disponibles para los clientes.

Para habilitar la marca de cliente frecuente en una base existente, ejecuta
`supabase/client-frequency.sql`.

Para negocios existentes, ejecuta también `supabase/business-hours.sql`. Si
actualizaste la función de alta, despliega la función con
`supabase functions deploy create-business-account`.

## Crear usuarios como administrador

La creación de usuarios se realiza mediante `supabase/functions/create-user`, nunca desde el navegador con la `service_role`.

1. Define `VITE_ADMIN_USER_ID` en el `.env` del frontend con el UUID de tu usuario administrador.
2. Configura `ADMIN_USER_ID` y `SUPABASE_SERVICE_ROLE_KEY` como secretos de la Edge Function.
3. Despliega la función con `supabase functions deploy create-user`.

Para `create-business-account`, el secreto debe contener exactamente el mismo
UUID que `VITE_ADMIN_USER_ID`:

```bash
supabase secrets set ADMIN_USER_ID=TU_UUID_DE_ADMIN
supabase functions deploy create-business-account
```

El formulario de creación solo se muestra a tu UUID y la función vuelve a validar el permiso en servidor.

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `oxlint-tsgolint` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
