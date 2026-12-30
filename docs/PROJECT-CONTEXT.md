# UI Batch LATAM: contexto completo del proyecto

> **Este documento describe la UI tal como existe y lo que falta para integrarla con el backend.**
> Para retomar el proyecto, léelo completo. Para las convenciones breves, ver `.github/copilot-instructions.md`.

---

## 1. Qué es y para qué sirve

**Batch** es un proceso de Equifax LATAM: un plugin Java sobre Apache Beam que ejecuta un pipeline definido en YAML. Ningún código de este repositorio forma parte de ese proceso.

**Flujo de negocio:**

1. El usuario deposita un archivo **CSV** en su casillero de **MFT** (Managed File Transfer).
2. MFT mueve el archivo a un **bucket GCS**. El archivo se detecta y comienza el proceso batch.
3. Para cada fila, el batch arma un JSON y consulta una API de enriquecimiento de datos del cliente.
4. El resultado vuelve a MFT como archivo de salida: un CSV procesado y un TXT de observaciones con los registros erróneos.

**Esta UI** permite hacer lo mismo que el depósito directo en MFT, pero de forma más amigable:

- Elegir **organización** y **orquestación (modelo)**. Un usuario puede tener varias organizaciones, y cada organización varias orquestaciones.
- Cargar el CSV. La UI lo deja en MFT y registra el proceso en la base de datos.
- Ver el estado de cada proceso y descargar la salida y las observaciones.
- Buscar procesos por rango de fechas.

**Acceso:**

- La app se abre **dentro de Liferay**, el portal de Equifax: el usuario inicia sesión y elige el portlet "Batch Management LATAM", que carga esta app en un iframe.
- El usuario debe estar asociado a una organización y tener el rol `LATAM_UI_BATCH_USER` o `LATAM_UI_BATCH_ADMIN`.

**Repositorios de referencia** (existen en GitHub de Equifax):

| Repo | Uso |
|---|---|
| `11919_LATAM_UI_BATCH-IC_FRONTEND_IIT` | UI **anterior y deprecada**, en Angular 14. De ahí salen la funcionalidad, los endpoints y el flujo MFT. Tiene muchas partes sin terminar (ver §8). |
| `10490_LATAM_ui-interconnect-frontend_IIT` | UI más actualizada de Equifax (Angular 20). Es la referencia de **infraestructura**: el handshake con Liferay, `env.js` en tiempo de ejecución, nginx, Docker, Jenkins y Jest. **No se copió su arquitectura** (NgModules) ni su librería propietaria `@signal/component-library` (componentes `efx-*`). |
| `EX UI.docx` | Especificación funcional de las pantallas. Este documento la resume. |

---

## 2. Estado actual (resumen)

| Área | Estado |
|---|---|
| Proyecto Angular 20 + Material 3 + grid de Bootstrap | ✅ Hecho |
| Tema Equifax (rojo `#981e32`) y estructura de carpetas | ✅ Hecho |
| Modal de selección Organización → Orquestación | ✅ Hecho, **conectado al API real** (`GET /api/organizations`) |
| Header con navegación y cambio de contexto | ✅ Hecho |
| Procesos Actuales (antes Pizarra de Trabajo) | ✅ Hecho, **conectada al API real** (`GET /api/listall`). Las descargas siguen simuladas. |
| Nuevo Procesamiento | ✅ Hecho: **sube el archivo a MFT (Files.com)** y luego crea el proceso (`POST /api/batch-processes`). |
| Buscar Procesos | ✅ Hecho, **conectado al API real** (`POST /api/batch-processes/search`). El admin puede ver sus procesos, los de todos o los de un usuario. |
| Páginas de error 403, 500 y no encontrada | ✅ Hecho |
| Pruebas unitarias (Jest, como 10490): 127 en verde, cobertura ~89 % | ✅ Hecho |
| Configuración de ejecución (`APP_CONFIG`), token local (`token.json`), proxy e interceptores de URL base y auth | ✅ Hecho |
| **Handshake con Liferay (token + dominio)** | ✅ Hecho (2026-12-30), `core/config/liferay-handshake.ts`, igual que 10490 |
| Usuario y roles leídos del token (JWT) | ✅ Hecho |
| **Descargas reales (Salida / Ver Obs.)** | ❌ Pendiente (siguen simuladas) |
| Subida a MFT (Files.com) desde la UI | ✅ Hecho y verificado contra UAT, mediante un proxy en el mismo dominio por CORS. Falta: nginx en los ambientes y la carpeta por orquestación. |
| **Descargas reales (Salida / Ver Obs.)** | ❌ Pendiente |
| Interceptores de errores globales y correlation id, guard de roles | ❌ Pendiente |
| Jest, ESLint, Dockerfile, nginx, `env.js` y Jenkins | ❌ Pendiente |

**Organizaciones, listado, creación y búsqueda de procesos vienen del backend.** Solo las descargas son de prueba. Cada punto que hay que reemplazar está marcado con `// TODO:` en el código.

---

## 3. Stack y decisiones técnicas

| Tema | Decisión |
|---|---|
| Framework | **Angular 20.3**, componentes standalone. Al crear el proyecto se eligió zone.js (no zoneless). |
| Node | 24.18 en local. El pipeline de Equifax usa contenedores node20 o node22; alinear con DevOps y agregar `engines` en `package.json`. |
| Componentes UI | **Angular Material 20 (M3)** + CDK. **No** usar la librería propietaria `efx-*`. |
| Layout | **Solo** el grid y las utilidades de Bootstrap 5.3, cargados como CSS en `angular.json` (`bootstrap-grid.min.css` + `bootstrap-utilities.min.css`). Sin reboot, sin componentes Bootstrap y sin su JS. |
| Estado | **Signals** en servicios (`signal`, `computed`, `asReadonly`). Sin NgRx. |
| Lectura de datos | `rxResource` (`params` + `stream`), que maneja la carga, los errores y la recarga. |
| Formularios | Reactive Forms **tipados**. |
| Plantillas | Control flow `@if` / `@for`, `ChangeDetectionStrategy.OnPush`. |
| Inyección | `inject()`, no constructores. |
| Inputs | `input()` / `input.required()`. Las rutas pasan `data` como inputs gracias a `withComponentInputBinding()`. |
| Idioma | Todo el texto visible está en **español**. `LOCALE_ID = 'es'`, paginador y calendario en español. |
| Tests | **Jest 29** + `jest-preset-angular` 14 (como 10490), en jsdom. `npm test` = `jest --coverage`; genera `coverage/lcov.info` y `test-report.xml` (`jest-sonar-reporter`) para Sonar. Configuración: `jest.config.js`, `setup-jest.ts` (zone.js + polyfills de `TextEncoder`, `Blob.stream()`/`text()`), `tsconfig.spec.json`. Migrado desde Karma/Jasmine el 2026-12-23. |

---

## 4. Estructura

```
src/
├── app/
│   ├── core/                         # Lo global y único en la app
│   │   ├── config/
│   │   │   ├── app-config.ts               # APP_CONFIG { apiBaseUrl, token } (InjectionToken)
│   │   │   ├── load-app-config.ts          # Resuelve APP_CONFIG antes del bootstrap (local / Liferay)
│   │   │   └── api-endpoints.ts            # API_PREFIX y rutas del backend (API.organizations, ...)
│   │   ├── http/
│   │   │   ├── api-base-url.interceptor.ts # Antepone apiBaseUrl a las rutas relativas
│   │   │   └── auth.interceptor.ts         # Authorization: Bearer (solo rutas de nuestro backend)
│   │   ├── i18n/
│   │   │   ├── spanish-date-adapter.ts     # Calendario dd/MM/yyyy + provideSpanishDates()
│   │   │   └── spanish-paginator-intl.ts   # "Registros por página", "1 – 15 de 23"
│   │   ├── models/
│   │   │   ├── organization.model.ts       # Organization, Orchestration
│   │   │   ├── batch-process.model.ts      # BatchProcess + BatchProcessDto + toBatchProcess(), ProcessStatus, reglas de descarga
│   │   │   └── user.model.ts               # User, CurrentUser, Role
│   │   └── services/
│   │       ├── context.service.ts          # Organización + orquestación activas (signals)
│   │       ├── organization.service.ts     # HTTP: GET /api/organizations
│   │       ├── batch-process.service.ts    # HTTP: listar (listall) y crear (batch-processes). MOCK: buscar y descargas
│   │       ├── mft.service.ts              # API key (mft/session) + subida a Files.com (begin_upload → PUT → end)
│   │       ├── user.service.ts             # MOCK: usuario actual, isAdmin, usuarios de la org
│   │       └── notification.service.ts     # Avisos (MatSnackBar) de éxito y error
│   ├── layout/header/                # Header: marca, navegación, contexto, botón 🏢
│   ├── shared/
│   │   ├── components/status-badge/  # Etiqueta de color por estado
│   │   ├── components/page-heading/  # Título centrado + organización · orquestación
│   │   ├── components/process-timespan/ # Columna Inicio / Término / Duración
│   │   ├── utils/timespan.ts         # describeTimespan / formatDuration
│   │   └── utils/save-file.ts        # Descargar un Blob en el navegador
│   ├── features/                     # Una carpeta por pantalla
│   │   ├── context-selector/         # Modal Organización → Orquestación + servicio que lo abre
│   │   ├── workboard/                # Procesos Actuales + process-summary.ts (contadores)
│   │   ├── new-process/              # Nuevo Procesamiento + validador, conteo de filas y process-submission.service.ts
│   │   ├── search/                   # Buscar Procesos + date-range.validator.ts
│   │   └── error/                    # 403 / 500 / no encontrada
│   ├── app.config.ts                 # Providers globales
│   ├── app.routes.ts                 # Rutas con loadComponent (carga diferida)
│   └── app.ts / app.html             # Shell: header + router-outlet; abre el modal al iniciar
├── environments/
│   ├── environment.model.ts          # Interfaz Environment
│   ├── environment.ts                # Producción (ng build): token vacío (lo entrega Liferay)
│   └── environment.development.ts    # Local (ng serve): importa ../../token.json, mockAdmin
├── styles/
│   ├── _palette.scss                 # Colores Equifax como variables SCSS y CSS (--brand-red, ...)
│   ├── _theme-colors.scss            # Paletas M3 generadas (ng g @angular/material:theme-color)
│   └── _theme.scss                   # mat.theme + overrides (rojo exacto, botones rectos, campos sin fondo)
└── styles.scss                       # Importa los parciales + estilos base globales
scripts/ensure-token.mjs              # Crea token.json vacío si no existe (postinstall / prestart)
proxy.config.json                     # /ui-batch-ic-backend → :8080/ui-batch-latam-backend · /mft-api → Files.com UAT · /mft-storage → S3
nginx/mft-proxy.conf.template         # Mismo reenvío de MFT para el nginx de los ambientes
mock-api/                             # Backend simulado (npm run mock:api): server.mjs + data/*.json
token.json                            # Token local (NO versionado, en .gitignore)
```

**Alias de imports** (`tsconfig.json`): `@core/*`, `@layout/*`, `@shared/*`, `@features/*`, `@env/*`. Hay que usarlos siempre en lugar de rutas relativas `../../`.

**Nombres de archivos:** se sigue el estilo de Angular 20, sin sufijo `.component`: `workboard-page.ts` define la clase `WorkboardPage`. Las pantallas se llaman `*-page` y los modales `*-dialog`.

---

## 5. Pantallas y comportamiento

### 5.1 Modal de contexto: Organización → Orquestación
`features/context-selector/`

- **Al iniciar** se abre de forma obligatoria (`disableClose`) y no se puede cerrar sin elegir.
- **Selectores**: Organización y luego Orquestación, que solo muestra las orquestaciones de la organización elegida.
  - Un selector solo se muestra si hay más de una opción. Si hay una sola, se autoselecciona.
  - Si hay **una sola organización con una sola orquestación**, el modal se acepta solo sin mostrarse.
  - **Las organizaciones sin orquestaciones no aparecen**: se filtran antes de abrir el modal con `selectableOrganizations()` en `context-selector.service.ts`. La selección automática se evalúa después del filtro.
- **Validación**: "Aceptar" se habilita solo con ambos campos completos. Los mensajes de error van en español.
- **Al aceptar**: se llama a `ContextService.setContext(org, orch)`, que todas las pantallas leen.
- **Reabrir**: el botón 🏢 del header reabre el modal con "Cancelar" y con la selección actual precargada.
- **Pantallas**: no se muestran hasta que existe un contexto (`@if (context.hasContext())` en `app.html`).

### 5.2 Procesos Actuales (`/workboard`, ruta por defecto)
`features/workboard/`

- **Estilo** (2026-12-15, "Tarjeta moderna", común a todas las pantallas): título centrado con `organización · orquestación` (`PageHeading`), contenido en tarjetas blancas (`.surface-card` en `src/styles/_layout.scss`), tablas centradas (`.data-table`). Diseño en `docs/superpowers/specs/2026-12-15-rediseno-procesos-actuales-design.md`.
- **Botones**: "Nuevo Procesamiento" navega a `/new-process`. **No hay botón "Actualizar"**: la lista se recarga sola (ver "Recarga").
- **Resumen**: contadores Total, En curso (Pendiente + Validación + Ejecución), Finalizados y Cancelados, calculados en el front (`summarizeProcesses`). Un código desconocido cuenta solo en Total.
- **Tabla** en la tarjeta "Lista de Archivos Procesados", con las columnas No., Archivo, Registros, **Inicio / Término / Duración**, Estado, Archivo procesado (Salida) y Observaciones (Ver Obs.).
- **Inicio / Término / Duración** (`ProcessTimespan`): Inicio = `createdAt` (el proceso empieza cuando el usuario sube el archivo; `processDate` no se usa porque se guarda recién al entrar en Ejecución). Término = `processEndDate`. Formato `dd/MM/yyyy HH:mm → HH:mm` (fecha completa en el término si cae otro día) y debajo `⏱ 12 min` / `1 h 05 min` / `2 d 3 h`. Sin término: `inicio → —`, sin duración ni texto de estado (el estado tiene su columna). Si el término es anterior al inicio, no se muestra duración.
- **Datos**: `GET /api/listall` con los headers `organization` y `orchestration`. El backend devuelve solo los procesos del usuario del token.
- **Orden**: los más recientes primero. El No. más alto es el más reciente.
- **Cantidad de registros**: `null` se muestra como `--`.
- **Botones por fila** (reglas en `batch-process.model.ts`). **Mandan los flags del backend**:
  - **Salida** se habilita si `hasSuccess === true` (`canDownloadOutput`). El archivo es `successFilename`.
  - **Ver Obs.** se habilita si `hasErrors === true` (`canDownloadObservations`). El archivo es `errorFilename`.
  - La descarga en sí **sigue simulada**, porque aún no hay endpoint, pero ya usa el nombre real del archivo.
- **Paginación**: 15, 30 o 50 por página.
- **Estados especiales**: barra de carga solo en la carga inicial (o mientras no hay datos), mensaje de error con "Reintentar" y la fila "No hay procesos registrados." cuando no hay datos.
- **Recarga**:
  - al cambiar de organización u orquestación;
  - **automática cada 15 s** (`WORKBOARD_REFRESH_MS` en `workboard-page.ts`), siempre, aunque no haya procesos en curso. Así también aparecen los procesos creados desde otra sesión;
  - la recarga automática no muestra la barra de carga, así que la tabla no parpadea;
  - se pausa con la pestaña oculta (`visibilityState`) y recarga de inmediato al volver;
  - no se lanza una recarga si la anterior sigue en curso.

### 5.3 Nuevo Procesamiento (`/new-process`)
`features/new-process/`

- **Selección de archivo**: zona para **arrastrar y soltar** el archivo, con el botón "Seleccionar archivo" (sobre un `<input type=file accept=".csv,.txt">` oculto). El archivo soltado pasa por la misma validación; si se sueltan varios se toma el primero, y durante la subida se ignora. Una ficha muestra nombre, tamaño y registros; el basurero quita el archivo.
- **Validaciones** (`csv-file.validator.ts`):
  - la extensión debe ser `.csv` o `.txt` (se valida la extensión, no el MIME, porque Excel en Windows reporta otro tipo);
  - **`.txt`** (desde 2026-12-09): se trata igual que un CSV (mismo contenido, se cuentan sus filas). Al subirlo a MFT se **renombra a `.csv`** con `toCsvFile()`, sin tocar el contenido, y se registra en el backend con ese nombre (`fileName` = `clientes.csv`). La UI solo le ahorra al usuario cambiar la extensión;
  - `.xlsx` **no** se acepta por ahora (requiere convertir el Excel en el navegador: separador, hoja, encabezado y librería por definir);
  - el nombre debe tener más de 3 letras sin contar la extensión;
  - el archivo no puede estar vacío (0 bytes);
  - el máximo es 400 MB.
- **Error**: si el archivo es inválido se muestra un mensaje en rojo y el archivo no queda seleccionado.
- **Cantidad de registros**: no hay campo para escribirla. **La UI la cuenta** al elegir el archivo (`count-csv-records.ts`):
  - **todas** las filas cuentan, porque el CSV no tiene encabezado;
  - se ignoran las líneas vacías;
  - el archivo se lee por stream, así que funciona hasta con 400 MB;
  - se muestra junto al nombre, por ejemplo "(27 bytes · 2 registros)";
  - un CSV sin filas con contenido se rechaza como vacío.
- **Botones**: "Regresar" vuelve a `/workboard`. "Procesar" (antes "Finalizar") se habilita solo con un archivo válido.
- **Al procesar**:
  `ProcessSubmissionService` ejecuta 3 etapas en orden; cada una empieza solo si la anterior terminó bien:
  1. **Key**: `GET /api/mft/session` devuelve la API key de Files.com en texto plano. En pantalla: "Preparando la subida a MFT…".
  2. **Subida a MFT** (`MftService.uploadFile`): "Subiendo archivo a MFT… NN %", con barra de avance real (ver §8.0.1). Al terminar entrega el **nombre único** del archivo en el bucket (`uniqueFileName`).
  3. **Registro**: `POST /api/batch-processes` con `{ fileName, uniqueFileName, recordsQuantity }` y los headers `organization`/`orchestration`. En pantalla: "Registrando proceso…".
     - `fileName`: nombre original que eligió el usuario.
     - `uniqueFileName`: `display_name` de la respuesta final de Files.com (paso `end`), **sin `.rle`**. Si no viene `display_name`, se usa el último segmento de `path`. Con este nombre el backend asocia los eventos de Pub/Sub al proceso y actualiza su estado.
     - Si MFT no informa el nombre único, el proceso **no se registra** y se muestra el error de la etapa de registro.
  - **Si sale bien**: aviso verde, navegación a `/workboard`, y el proceso aparece con el estado que informa el API (PENDIENTE).
  - **Si falla**: el aviso rojo indica la etapa y el usuario se queda en la pantalla con su archivo. Si falló el registro, se le avisa que **el archivo ya quedó en MFT**.
  - **Archivo con el mismo nombre**: si ya existe en la carpeta, **se sobrescribe**, que es el comportamiento por defecto de Files.com (decisión del equipo).

### 5.4 Buscar Procesos (`/search`)
`features/search/`

- **Fechas**: Inicio y Término con `mat-datepicker`. Se pueden escribir a mano con el formato `dd/mm/aaaa`.
- **Reglas de fechas**:
  - ambas son obligatorias;
  - no se aceptan fechas futuras;
  - Inicio no puede ser mayor que Término;
  - el rango máximo es **30 días** (`MAX_RANGE_DAYS` en `date-range.validator.ts`).
- **Quién se busca** (`SearchScope` en `batch-process.model.ts`):
  - **Usuario normal** (`LATAM_UI_BATCH_USER`): no ve ninguna opción; siempre busca **sus** procesos.
  - **Administrador** (`LATAM_UI_BATCH_ADMIN`): selector **"Ver"** con tres opciones:
    - **Mis procesos** (por defecto);
    - **Todos los usuarios**;
    - **Un usuario**: aparece un segundo selector con los usuarios que tienen procesos en la orquestación (`GET /api/batch-processes/users`), y es obligatorio elegir uno.
  - Con "Todos los usuarios" o "Un usuario", la tabla agrega la columna **Usuario** (`userName` del API).
  - **Seguridad**: el rol se lee del token solo para decidir qué se muestra; **el backend responde 403** si alguien sin rol admin pide procesos de otros usuarios.
- **Llamada**: `POST /api/batch-processes/search` con los headers `organization`/`orchestration` y el body `{ startDate, endDate, allUsers, userId?, timeZone }`.
  - Las fechas van en formato `dd/MM/yyyy` (día local).
  - `timeZone` es la zona IANA del navegador (por ejemplo `America/Santiago`), para que el backend busque **días locales completos** y no días UTC.
- **Botones**: "Buscar" se habilita con el formulario válido. "Limpiar" borra las fechas y los resultados.
- **Resultados**: No., Nombre, Fecha (`dd-MM-yyyy`), Estado y Cantidad, en orden cronológico (No. 1 es el más antiguo) y con paginación de 15.
- **Mensajes**: "Seleccione un rango de fechas y presione Buscar." antes de buscar, y "No se encontraron procesos en el rango seleccionado." si no hay resultados.
- **Recarga**: la búsqueda se vuelve a ejecutar sola al cambiar de organización u orquestación.

### 5.5 Estados de proceso
Los estados vienen de la tabla `batch_status`. El enum es `ProcessStatus` en `batch-process.model.ts`.

- **Texto**: es el que envía el API en el campo `status`, sin traducir.
- **Color**: se elige según `statusCode` (`STATUS_TONE` / `statusTone()`). La etiqueta es `shared/components/status-badge`.
- **Indicador** (opción "punto en vivo", elegida por el usuario): además del color, la etiqueta lleva un punto a la izquierda del texto:
  - **en curso** (VALIDACIÓN y EJECUCIÓN): punto sólido que emite una onda animada (`badge--active`);
  - PENDIENTE y códigos no contemplados: punto hueco, **sin animación**, porque son procesos en cola y algunos quedan pendientes por días;
  - FINALIZADO y CANCELADO: punto sólido sin animación.
  - Con `prefers-reduced-motion` la onda se desactiva.
  - La tabla de Procesos Actuales usa `trackBy` (id), así que la recarga automática no reinicia la animación.

| `statusCode` | `status` (texto que se muestra) | Color |
|---|---|---|
| 001 | PENDIENTE | gris claro con borde |
| 002 | VALIDACIÓN | gris |
| 003 | EJECUCIÓN | naranja |
| 004 | FINALIZADO | verde |
| 005 | CANCELADO | rojo |
| otro | el texto que envíe el API | gris claro (neutro); si no viene texto, "Desconocido" |

---

## 6. Modelo de datos (backend: PostgreSQL, schema `uibatchlatam`)

```
batch_user (id, is_admin, last_access, user_name, user_id)
batch_organization (id, organization_name)
batch_orchestration (id, orchestration_name)
batch_user_detail (id, batch_user_id FK, batch_organization_id FK, batch_orchestration_id FK)   -- UNIQUE (user, org, orch)
batch_status (id, status_code, status_name)        -- 001..005
batch_process (id, created_at, file_name, file_process, process_date, records_quantity, uuid*,
               batch_status_id FK, batch_user_detail_id FK)
               -- * desde 2026-12-08 el API ya no usa uuid: expone uniqueFileName (nombre del archivo en el bucket).
               --   Nombre de la columna por confirmar con backend.
batch_process_detail (id, instance_id, process_type, message, type, created_at, batch_process_id FK)
batch_output (id, output_name)
batch_output_result (output_id FK, process_id FK, records_quantity)   -- PK (output_id, process_id)
```

**El API no envía `id` de organización ni de orquestación**: el **nombre** es el identificador en todo el front (modal, `ContextService`, parámetros de los servicios).

**Relación con los modelos del front:**

| Front | Backend |
|---|---|
| `Organization` | `batch_organization` |
| `Orchestration` | `batch_orchestration` |
| `User` | `batch_user` |
| `BatchProcess` | `batch_process` + estado |

`batch_user_detail` es la que define qué orquestaciones de qué organización puede usar cada usuario. **Los modelos del front son una propuesta.** Al integrar, hay que ajustarlos a los DTO reales del backend o mapear en el servicio. Conviene mapear en el servicio para no tocar las pantallas.

---

## 7. Datos de prueba (mocks) y dónde reemplazarlos

| Servicio | Método | Qué simula | Reemplazar por |
|---|---|---|---|
| ~~`OrganizationService`~~ | ~~`getOrganizations()`~~ | ✅ **Ya usa el API real**: `GET /ui-batch-latam-backend/api/organizations` | — |
| ~~`UserService`~~ | ~~`currentUser`~~ | ✅ **Se lee del token** (`core/auth/jwt.ts`): `UserId`, `name` y `roles` sin el prefijo `EFX_IC_ROLE_`. Solo si el token no es un JWT (modo mock con token `"local"`) se usa "Usuario Demo", admin según `environment.mockAdmin` | — |
| ~~`UserService`~~ | ~~`getOrganizationUsers(organization, orchestration)`~~ | ✅ **Ya usa el API real**: `GET /api/batch-processes/users` | — |
| ~~`BatchProcessService`~~ | ~~`getProcesses(organization, orchestration)`~~ | ✅ **Ya usa el API real**: `GET /api/listall` | — |
| ~~`BatchProcessService`~~ | ~~`searchProcesses(criteria)`~~ | ✅ **Ya usa el API real**: `POST /api/batch-processes/search` | — |
| ~~`BatchProcessService`~~ | ~~`createProcess(organization, orchestration, fileName, uniqueFileName, recordsQuantity)`~~ | ✅ **Ya usa el API real**: `POST /api/batch-processes`, después de la subida a MFT. | — |
| `BatchProcessService` | `downloadOutput` / `downloadObservations` | Blob CSV/TXT de ejemplo | Descarga real (backend/MFT) |

- **Persistencia de los mocks**: guardan los datos en memoria (`mockStore`) y se pierden al recargar la página.
- **Fechas de prueba**: se generan respecto del día de hoy, para que la búsqueda de los últimos 30 días encuentre resultados.
- **Flag `mockAdmin`**: solo aplica cuando el token no es un JWT (modo mock). Con un token real, los roles salen del token.
- **Firmas de los métodos**: las pantallas solo dependen de ellas. Si se mantienen, la integración no requiere tocar los componentes.

---

## 8. Pendiente: integración con el backend (guía)

### 8.0 Ya implementado: configuración, token local y host dinámico
- **`main.ts`** llama a `loadAppConfig()` y recién después hace `bootstrapApplication`, entregando `APP_CONFIG = { apiBaseUrl, token }`.
- **Modo local** (`ng serve`, `production: false`):
  - el token se lee de **`token.json`** en la raíz del proyecto. Es solo el token entre comillas (`"eyJ..."`); si se pega con el prefijo `Bearer `, se quita;
  - `apiBaseUrl` es `''`, así que las llamadas van a `http://localhost:4200/ui-batch-ic-backend/...` y el **proxy** (`proxy.config.json`, configurado en `angular.json`) las reenvía a `http://localhost:8080/ui-batch-latam-backend/...` (context-path del backend).
- **`token.json`**:
  - está en `.gitignore`;
  - lo crea vacío `scripts/ensure-token.mjs` (`postinstall` y `prestart`). Debe existir porque `tsconfig.app.json` compila todo `src/`, incluso en el build de producción.
- **Modo Liferay** (`production: true`): `loadFromLiferay()` usa `requestPortalSession()` (§8.1) y devuelve `{ apiBaseUrl: backendDomain, token }`. El `backendDomain` que entrega Liferay es el **host dinámico** por ambiente.
- **Interceptores funcionales** (en `app.config.ts`, en este orden):
  1. `apiBaseUrlInterceptor` antepone `apiBaseUrl` a las URLs que empiezan con `/`;
  2. `authInterceptor` agrega `Authorization: Bearer` **solo** a las URLs que contienen `/ui-batch-ic-backend/api`, para no enviar el token a MFT ni a otros servicios.
- **Rutas del API**: en `core/config/api-endpoints.ts`. Agregar ahí cada endpoint nuevo.
- **Carga inicial**: mientras se obtienen las organizaciones se muestra `LoadingCard` (`shared/components/loading-card`) sobre el mismo fondo del modal. La señal es `ContextSelectorService.loading`.
- **Backend simulado**: `npm run mock:api` levanta `mock-api/server.mjs` en :8080, con una demora configurable (`MOCK_DELAY_MS`, por defecto 2000) y 401 si falta el token. **Cada endpoint que se integre debe agregarse también al mock** (`ROUTES` + JSON en `mock-api/data/`).
- **Errores al obtener organizaciones** (`organizationsErrorMessage` en `context-selector.service.ts`). La app muestra el mensaje con un botón "Reintentar":
  - 401/403 → "No autorizado…";
  - status 0 → "No fue posible conectar con el servidor";
  - ninguna organización con orquestaciones (o lista vacía) → "Su usuario no tiene organizaciones con orquestaciones asociadas…".

### 8.0.1 Subida a MFT (Files.com)
- **Fuente**: el flujo se verificó contra la OpenAPI oficial (`https://app.files.com/api/rest/v1/swagger_doc.json`) y el SDK oficial de JavaScript (`Files-com/files-sdk-javascript`, `src/Upload.js`).
- **CORS (verificado el 2026-11-26 contra UAT)**:
  - la API de Files.com **no responde CORS** a ningún origen (el preflight devuelve 401 sin cabeceras);
  - el almacenamiento S3 de la URL prefirmada **solo acepta los dominios de Files.com** (`localhost` recibe 403).

  Desde Postman o Node funciona porque CORS solo lo aplican los navegadores.
- **Solución: proxy en el mismo dominio de la UI.** El navegador nunca llama a Files.com ni a S3 directamente:
  - `filesBaseUrl = '/mft-api'`: las llamadas a la API van a la propia UI, que las reenvía a `https://files.<ambiente>.latam.equifax.com`.
  - **Dos tipos de URL de subida según la carpeta** (verificado el 2026-11-26):
    - carpetas con almacenamiento nativo, como `produbanco-iv`: la `upload_uri` es de **S3** (`s3.amazonaws.com/...`);
    - carpetas conectadas a una integración, como `produbanco`: la `upload_uri` es del **propio Files.com** (`files.uat.../integrations/b-N/uploads?...`) y trae `headers: { Host: app-us-east-1.files.com }`. Ese header **no es necesario**: el PUT responde 200 con y sin él.
      - Estas carpetas tienen el behavior **`remote_server_mount`**: el archivo se escribe en un servidor remoto y **no queda visible en la web de Files.com**, aunque la subida responda bien. Para verlo, consultar `GET /behaviors/folders/{path}?ancestor_behaviors=true`. En UAT, `interconnect/produbanco/inbound` monta `ext/bto/BTOPRBNIV/incoming`.
  - `mftUploadProxies`: lista de `{ host, path }`. `MftService.storageUrl()` reescribe la `upload_uri` según su host, conservando la ruta y la query, porque la firma depende de ellas:
    - `files.uat.latam.equifax.com` → `/mft-api`;
    - `s3.amazonaws.com` → `/mft-storage`.
  - Los headers que el navegador no permite enviar (`Host`, `Content-Length`, …) se omiten en el PUT, igual que en el SDK oficial.
  - **Local**: el reenvío lo hace `proxy.config.json` (`ng serve`). Se verificó en Chrome: `begin_upload` y `PUT` respondieron 200 con ETag.
  - **Ambientes**: el reenvío lo hará el nginx del contenedor de la UI con `nginx/mft-proxy.conf.template` (variables `MFT_FILES_HOST` y `DNS_RESOLVER`). **Pendiente**: integrarlo cuando se arme el Dockerfile y validarlo con DevOps. Los archivos de hasta 400 MB pasan por el pod de la UI.
  - `apiBaseUrlInterceptor` solo antepone el dominio del backend a `/ui-batch-ic-backend/...`, así que `/mft-api` y `/mft-storage` no se tocan.
- **Carpeta destino**: `MftService.inboundFolder(orquestación)`. Si `mftFolderOverride` tiene valor, se usa esa carpeta; si no, `interconnect/{orquestación}/inbound`.
  - En development hoy es `interconnect/produbanco-iv/inbound`, la carpeta destino correcta. Tiene almacenamiento nativo, así que la subida va a S3 por `/mft-storage` y el archivo se ve en la web. El behavior `file_expiration` del sitio borra los archivos a los 2 días.
  - **Pendiente**: dejar `mftFolderOverride` vacío cuando existan las carpetas por orquestación.
- **Pasos**:
  1. `POST {files}/api/rest/v1/file_actions/begin_upload/{path}`, con el header `X-FilesAPI-Key` y body `{ size, mkdir_parents: true }`. Devuelve `[{ ref, part_number, partsize, upload_uri, http_method, headers }]`.
  2. `PUT upload_uri` con los bytes de la parte (`file.slice`), los `headers` que indicó el paso 1 y **sin** la API key. Se guarda el `ETag`.
     - Si quedan bytes, se pide la siguiente parte con `begin_upload` + `{ part, parts: 1, ref }`.
  3. `POST {files}/api/rest/v1/files/{path}` con `{ action: 'end', ref, etags: [{ etag, part }], size }`, que devuelve el `FileEntity` (`path`, `display_name`).
     - `display_name` puede diferir del nombre subido (en UAT llega como `BATHICLAT62161UAT_ecicprodubanco-produbanco-iv20261208171659000.csv`). `toUniqueFileName()` lo convierte en el `uniqueFileName` que se envía al backend: le quita `.rle` y, si no viene, usa el último segmento de `path`.
- **Codificación de la ruta**: `{path}` va sin "/" inicial y con `encodeURIComponent`, igual que el SDK oficial.
- **Avance**: se usa el backend **XHR** de `HttpClient` (se quitó `withFetch()`), porque `fetch` no informa el avance de subida.
- **Red corporativa (inspección SSL)**: en el PC de la empresa, el proxy de `ng serve` (Node) falló hacia `s3.amazonaws.com` con `self-signed certificate in certificate chain`. Node no usa los certificados de Windows.
  - **Solución en local**: `$env:NODE_OPTIONS="--use-system-ca"` (Node 22+) o `NODE_EXTRA_CA_CERTS` con el certificado raíz corporativo.
  - **Carpetas de integración** (como `produbanco`): no usan S3, así que no tienen este problema. La carpeta actual, `produbanco-iv`, **sí usa S3**. Por eso `npm start` ya ejecuta `ng serve` con `node --use-system-ca` (ver `package.json`). Si se levanta con `ng serve` directo, hay que definir antes `$env:NODE_OPTIONS="--use-system-ca"`.
  - **Ambientes**: confirmar con DevOps si los contenedores salen a internet con inspección SSL.
- **Seguridad**: la API key llega al navegador. Se pedirá al equipo de backend que tenga **permisos mínimos** (solo escribir en las carpetas `inbound`).
- **Archivo de prueba en UAT**: el 2026-11-26 se subió `prueba_ui_batch_20261126.csv` (2 filas ficticias) a `/interconnect/produbanco-iv/inbound` para validar el flujo.

### 8.1 Handshake con Liferay ✅ (2026-12-30, `core/config/liferay-handshake.ts`)
La app corre en un iframe de Liferay y **no tiene login propio**. Está implementado con el mismo protocolo de 10490 (`src/main.ts`); además (por Sonar) envía `AngularAppReady` solo al origen del portal y solo acepta mensajes de ese origen; el origen sale de `location.ancestorOrigins` o `document.referrer` (si no se puede determinar, la app inicia sin sesión). También exige los campos que necesita `get_token` y tiene un timeout de 30 s (la app inicia sin sesión en vez de quedar en blanco). Config del portlet en npe: Application URI `https://dev-iclatam.npe.intl.ca-nane1.gcp.efx/ui-batch-ic-frontend/`, Include Access Token ✅, atributo `backendDomain` = `https://dev-iclatam.npe.intl.ca-nane1.gcp.efx`. Patrón de 10490:

1. En `main.ts`, **antes** de `bootstrapApplication`, escuchar `window.addEventListener('message', ...)`.
2. Avisar al portal con `window.parent.postMessage('AngularAppReady', '*')`. En 10490 se hace después de unos 4 s.
3. El mensaje trae datos de Liferay. En 10490: `{ snu, sessionId, serverName, serverPort, isSecure, otk, backendDomain, ... }`. En 11919 (más simple): `{ backendDomain, accessToken }`.
4. En 10490 se obtiene el token con `GET ${protocol}://${serverName}${port}/o/get_token?snu=..&sessionId=..&otk=..`, que devuelve `{ token: "<json con access_token>" }`.
5. Devolver `{ apiBaseUrl: backendDomain, token }` desde `loadFromLiferay()` en `core/config/load-app-config.ts`. `main.ts` ya lo entrega como `APP_CONFIG`.
6. ⚠️ El repo 11919 tiene un JWT real versionado en `token.json`; **no repetir eso**. Aquí `token.json` está en `.gitignore`.
7. Mejoras a considerar respecto de los repos anteriores:
   - ✅ **validar `event.origin`** del mensaje (hecho);
   - manejar el timeout (11919 espera 10 s) navegando a `/500`;
   - definir con el equipo qué pasa cuando el token expira. Ninguna de las UI anteriores lo refresca.

### 8.2 HTTP (pendiente)
- **Ya hechos**: URL base, auth y proxy (ver §8.0).
- **Interceptores que faltan** (agregarlos a `withInterceptors([...])`):
  - **correlation id**: header `Correlation-Id` con `crypto.randomUUID()`, como en 10490;
  - **error global**: 401/403 → `/403`; 5xx → `NotificationService.error(...)` o `/500` si es fatal.
- **Content-Type**: 10490 envía `application/vnd.com.equifax.latam.service.v1+json`; confirmar si el backend batch lo requiere.
- **Hosts**: no escribir hosts a mano en el código. 11919 lo hacía; no repetirlo.

### 8.3 Endpoints
**Backend nuevo** (`ui-batch-latam-backend`, puerto local 8080). ⚠️ (2026-12-30) La UI llama a la ruta **pública** `/ui-batch-ic-backend/api/...` (`API_PREFIX`), que es donde el ingress de npe publica el backend (el slot de la app vieja; `/ui-batch-latam-backend/` da 404 en npe). El context-path del backend sigue siendo `/ui-batch-latam-backend`, y en local el proxy traduce. Las rutas de la tabla son las del backend:

| Uso | Método + ruta | Estado |
|---|---|---|
| Organizaciones del usuario con sus orquestaciones | `GET /ui-batch-latam-backend/api/organizations` → `[{ name, orchestrations: [{ name }] }]` | ✅ Integrado (`OrganizationService`) |
| Procesos del usuario del token | `GET /ui-batch-latam-backend/api/listall` (headers `organization`, `orchestration`) → `[{ id, fileName, uniqueFileName, recordsQuantity, createdAt, statusCode, status, hasSuccess, successFilename, hasErrors, errorFilename, ... }]` | ✅ Integrado (`BatchProcessService.getProcesses`) |
| API key de Files.com | `GET /ui-batch-latam-backend/api/mft/session` → texto plano con la key | ✅ Integrado (`MftService.getFilesApiKey`) |
| Crear proceso | `POST /ui-batch-latam-backend/api/batch-processes` (headers `organization`, `orchestration`), body `{ fileName, uniqueFileName, recordsQuantity }` (`recordsQuantity` entero >= 0) → `{ id, fileName, recordsQuantity, statusCode, status, organization, orchestration }` | ✅ Integrado (`BatchProcessService.createProcess`) |

| Buscar procesos | `POST /ui-batch-latam-backend/api/batch-processes/search` (headers `organization`, `orchestration`), body `{ startDate, endDate, allUsers, userId?, timeZone }`. 403 si un no admin pide procesos de otros | ✅ Integrado (`BatchProcessService.searchProcesses`) |
| Usuarios con procesos (admin) | `GET /ui-batch-latam-backend/api/batch-processes/users` (headers `organization`, `orchestration`) → `[{ userId, name }]`. 403 si no es admin | ✅ Integrado (`UserService.getOrganizationUsers`) |

**Headers de contexto**: los endpoints de procesos requieren `organization` y `orchestration`. Cada método de `BatchProcessService` los envía de forma explícita con `contextHeaders()`.

**Mapeo de la respuesta**: se hace con `toBatchProcess()` en `batch-process.model.ts`. El texto del estado es `status` y el color sale de `statusCode` (001–005); un código no contemplado se muestra con color neutro.

**Endpoints de la UI anterior (11919)**: sirven solo como referencia del backend antiguo (`/ui-batch-ic-backend`). Confirmar los equivalentes con el equipo de backend.

| Uso | Método + ruta | Notas |
|---|---|---|
| Usuario, roles y organizaciones | `GET /api/information` | Devolvía `{ roles, organizations[{uuid, configurations[{orchestrations[]}]}], userId, name, ... }`. La nueva UI **no usa "configuración"**: solo Organización → Orquestación. |
| Listar procesos | `POST /data-service/process/list` | |
| Crear proceso | `POST /data-service/process/create` | Body: `{ fileName, recordsQuantity, processDate, status, createdAt, ... }` |
| Buscar procesos | `POST /data-service/process/search` | Body: `{ startDate:'DD/MM/YYYY', endDate:'DD/MM/YYYY', userId, ... }` |
| Usuarios de la organización (admin) | `POST /data-service/user/findByClient` | |
| Sesión MFT | `GET /data-service/mft/session` | Devuelve `{ cookies[], csrfToken }` |

**Flujo de subida a MFT en 11919** (como referencia de lo que hay que reemplazar en `createProcess`):

1. `GET /data-service/mft/session` → `{ cookies, csrfToken }`.
2. `POST https://mft.latam.equifax.com/api/v2.0/fileOperations` (header `csrfToken`) → `{ id }`.
3. `POST .../fileOperations/{id}` con `FormData` (campo `file`).
4. `POST /data-service/process/create`.

⚠️ 11919 escribía cookies de MFT con `document.cookie` desde el navegador y la carpeta destino estaba fija en `/prueba/`. **Se recomienda que el backend haga de intermediario con MFT**: el front sube el archivo al backend en un solo `POST multipart`. Hay que definirlo con el equipo de backend.

**Descargas** (Salida / Ver Obs.): en 11919 **nunca se implementaron**. Hay que definir el endpoint con backend; puede ser un GET que devuelva un Blob, que luego se pasa a `saveFile()`.

### 8.4 Roles y guard
- Al recibir el usuario: si no tiene organizaciones → `/500`; si no tiene rol batch → `/403`. Es el mismo comportamiento de 11919 y 10490.
- Crear un **guard funcional** (`CanActivateFn`) que exija `LATAM_UI_BATCH_USER` o `LATAM_UI_BATCH_ADMIN`.
- El token de Okta trae los roles con el prefijo `EFX_IC_ROLE_` (por ejemplo `EFX_IC_ROLE_LATAM_UI_BATCH_USER`). Confirmar si el backend lo quita.

### 8.5 Infraestructura (copiar de 10490)
- **Jest**: ✅ hecho (2026-12-23), ver §Tests.
- **ESLint**: flat config de angular-eslint 20, con las reglas estrictas de 10490.
- **Configuración en tiempo de ejecución**: ✅ base hecha (2026-12-23): `public/assets/env/env.template.js` (sin variables aún) + `public/assets/env/env.js` (valores por defecto, versionado) + `generate-env.sh` (lee `/opt/config/application.properties` y ejecuta `envsubst`); `index.html` carga `env.js`.
- **Docker y nginx**: ✅ `nginx/nginx.conf` y `nginx/default.conf` (copiados de 10490): puerto 8080, `try_files ... /index.html`, sin caché, `<prefijo>/manage/info` (version.json) y `<prefijo>/manage/health` (health.json). Acepta los prefijos `/ui-batch-ic-frontend/` y `/ui-batch-latam-frontend/`, y también la raíz. Pendiente: incluir `nginx/mft-proxy.conf.template` (requiere envsubst al iniciar y validar con DevOps).
- **Build**: ✅ `npm run build` = `ng build --base-href /ui-batch-ic-frontend/ --deploy-url /ui-batch-ic-frontend/` (2026-12-30): es la ruta que hoy publica el ingress en npe (ApplicationSet `ui-batch-ic-frontend-build-pom.yaml`, el slot de la app vieja). Con `/ui-batch-latam-frontend/` los JS daban 404. Si DevOps crea una ruta propia `/ui-batch-latam-frontend/`, solo hay que cambiar el `--base-href`/`--deploy-url` (nginx ya la acepta).
- **Jenkins**: ✅ pipeline verde en `feature/development` (2026-12-24), con build, tests, Sonar, Fortify, publish, imagen y deploy npe (`github-npe-deploy`). `IMAGE_PATH` = `.../lat-ic-core/ui-batch-latam-frontend` (el mismo nombre del `package.json`, sin `-build-pom`). Pendientes: el ID de Nexus IQ (`nexusIQ`, hoy queda UNSTABLE), el BAP del ticket SNOW (hoy `BAP0011919`, el de la app vieja) y confirmar que `YAML_PATH` apunte al ApplicationSet propio de esta app.

---

## 9. Cómo correr

```bash
npm install                     # también crea token.json vacío si no existe
# Pega tu token en token.json (entre comillas) y levanta el backend en :8080,
# o usa el backend simulado: npm run mock:api (cualquier token sirve, ej. "local")
npm start                       # http://localhost:4200 (ng serve con --use-system-ca + proxy a :8080; sube a Files.com de UAT)
npm run start:mock              # igual, pero Files.com también simulado por el mock (usar con npm run mock:api)
npm test                        # pruebas (Jest, sin navegador) + cobertura para Sonar
ng build                        # build de producción → dist/ui-batch-latam-frontend
```

> ⚠️ **Usar `npm start`, no `ng serve` directo.** `npm start` ejecuta `node --use-system-ca node_modules/@angular/cli/bin/ng.js serve`, para que el proxy local confíe en el certificado de la red corporativa al reenviar a S3 (§8.0.1). Si se usa `ng serve` directo, la subida falla con `[vite] http proxy error: /objects.brickftp.com/... self-signed certificate in certificate chain`, salvo que se defina antes `$env:NODE_OPTIONS="--use-system-ca"`.

**Prueba manual rápida:**

1. Al abrir la app, elige una organización y una orquestación. Vienen del backend real; sin backend o sin token verás un error con "Reintentar".
2. En Procesos Actuales, prueba Salida y Ver Obs.
3. En Nuevo Procesamiento, sube un `.csv` y verás que aparece en Procesos Actuales.
4. En Buscar Procesos, elige un rango dentro de los últimos 30 días.
5. Con 🏢 cambia a otra orquestación; la cantidad de procesos de prueba varía según el nombre.

---

## 10. Decisiones tomadas con el usuario (no cambiar sin consultar)

1. Selección de **2 niveles**: Organización → Orquestación. El concepto "Configuración" de 11919 **no aplica**.
2. El comportamiento del modal es igual al de 11919: obligatorio al inicio, autoselección y reapertura desde el header.
   **Excepción**: las organizaciones sin orquestaciones **no se muestran** (pedido del equipo; antes se mostraban con un error, como en 11919).
3. **Sin campo "Cantidad de registros"** en Nuevo Procesamiento: **la UI cuenta las filas del CSV** (todas cuentan, porque no hay encabezado) y las envía como `recordsQuantity`.
4. Salida y Ver Obs. se habilitan según `hasSuccess` / `hasErrors` del backend.
5. **El nombre del estado se toma del API** (campo `status`), incluido PENDIENTE. Esto reemplaza la regla del documento EX UI.docx, que mostraba solo 4 estados. El `statusCode` define solo el color.
6. Buscar Procesos: el **administrador** puede ver sus procesos, los de todos los usuarios o los de un usuario específico; el **usuario normal** solo ve los suyos. El backend lo valida (403).
7. Rango máximo de búsqueda: **30 días**, según `EX UI.docx`. 11919 usaba 365.
8. Paleta Equifax: rojo `#981e32`, gris `#4d545a`, naranja `#ffa900`, gris de botón `#9d9d9d`. Fuente Open Sans.
9. Material + grid de Bootstrap. **No** usar la librería propietaria `efx-*` de 10490.
10. Los estados llevan etiquetas de color. La UI anterior los mostraba como texto plano.
11. **Carpeta MFT de pruebas en UAT: `interconnect/produbanco-iv/inbound`** (`mftFolderOverride` en `environment.development.ts`), confirmada por el usuario el 2026-11-26. **No** usar `interconnect/produbanco/inbound`: tiene un `remote_server_mount`, así que el archivo no queda en Files.com ni se ve en la web.

---

## 11. Registro de cambios

### 2026-12-08: el proceso se identifica por el nombre único del archivo (ya no por UUID)
- **Contexto**: el backend cambió el contrato de creación. Para asociar los eventos de Pub/Sub al proceso y actualizar su estado, ahora usa el nombre único con que el archivo queda en el bucket.
- **Cambio en `POST /api/batch-processes`**: body `{ fileName, uniqueFileName, recordsQuantity }`. Antes era `{ filename, recordsQuantity }`; ojo con la `N` mayúscula de `fileName`.
  - `uniqueFileName` sale del `display_name` de la respuesta `end` de Files.com, sin `.rle` (`toUniqueFileName()` en `mft.service.ts`). `MftService.uploadFile` lo entrega en su última emisión y `ProcessSubmissionService` lo pasa a `BatchProcessService.createProcess(org, orq, fileName, uniqueFileName, recordsQuantity)`.
  - Si no llega el nombre único, el proceso no se registra.
- **Cambio en el listado (`GET /api/listall`)**: `BatchProcessDto` reemplaza `uuid` por `uniqueFileName`. Las pantallas no lo muestran.
- **Mock** (`mock-api`): valida el body nuevo (`recordsQuantity >= 0`) y los datos de ejemplo traen `uniqueFileName` en lugar de `uuid`.
- **Pendiente**:
  - confirmar con backend que `listall` devuelve `uniqueFileName`. Es un supuesto: no se pudo verificar porque el backend local no estaba levantado;
  - probar la subida completa en UAT con el contrato nuevo.

### 2026-11-26: la subida a MFT no aparecía en Files.com
- **Síntoma**: la subida y la creación del proceso terminaban bien, pero el archivo no aparecía en la web de Files.com, en `/interconnect/produbanco/inbound`.
- **Causa 1**: esa carpeta tiene el behavior `remote_server_mount` (`lt_ext_bto_produbanco_iv` → `ext/bto/BTOPRBNIV/incoming`). Files.com reenvía el archivo a un servidor remoto, así que la carpeta se ve vacía.
  - Se verificó con la API, en solo lectura: `GET /folders/...` y `GET /behaviors/folders/...?ancestor_behaviors=true`.
  - No se pudo confirmar si el archivo llegó al servidor remoto: `/history` exige ser administrador del sitio.
- **Cambio 1**: `mftFolderOverride` = `interconnect/produbanco-iv/inbound`. Es una carpeta nativa, así que el archivo sí se ve en la web.
- **Causa 2**: en esa carpeta la `upload_uri` es de S3. El proxy de `ng serve` (Node) falló con `self-signed certificate in certificate chain` por la inspección SSL de la red corporativa.
- **Cambio 2**: el script `start` de `package.json` ahora es `node --use-system-ca node_modules/@angular/cli/bin/ng.js serve`.
  - Se verificó en este PC (Node 22.18): sin la opción, la conexión a S3 falla; con ella, responde.
  - La subida completa se probó con éxito desde la UI.
- **Pendiente**:
  - confirmar con el administrador de Files.com si el mount de `produbanco` → `BTOPRBNIV` es correcto;
  - confirmar con DevOps si el nginx de los ambientes también pasa por la inspección SSL.
