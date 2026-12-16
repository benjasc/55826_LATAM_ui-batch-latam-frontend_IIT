# Rediseño "Procesos Actuales" — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aplicar el estilo "Tarjeta moderna" con textos centrados a toda la UI, renombrar la pizarra a "Procesos Actuales", agregar la columna Inicio / Término / Duración, contadores por estado, arrastrar y soltar y el botón "Procesar".

**Architecture:**
- Las clases globales de estilo van en un nuevo parcial `src/styles/_layout.scss`, y un componente compartido `PageHeading` da el título centrado más el contexto.
- La lógica nueva va en funciones puras con pruebas unitarias:
  - `describeTimespan` / `formatDuration` para las fechas;
  - `summarizeProcesses` para los contadores.
- Un componente `ProcessTimespan` usa esas funciones y se comparte entre la pizarra y la búsqueda.

**Tech Stack:** Angular 20 (standalone, signals, OnPush), Angular Material 20, SCSS, Karma/Jasmine.

**Spec:** `docs/superpowers/specs/2026-12-15-rediseno-procesos-actuales-design.md`

## Global Constraints

- Textos visibles en español. Nombres exactos:
  - "Procesos Actuales";
  - "Inicio / Término / Duración", con un `<br>` después de "Término /";
  - "Procesar";
  - "+ Nuevo Procesamiento";
  - contadores "Total", "En curso", "Finalizados", "Cancelados".
- Sin librerías nuevas. El arrastrar y soltar usa los eventos nativos `dragover`, `dragleave` y `drop`.
- Paleta existente (`var(--brand-red)`, etc.), Open Sans y `StatusBadge` sin cambios.
- Inicio = `createdAt`. Término = `processEndDate`. Nunca se muestra texto de estado en la columna de fechas.
- Formato de la duración:
  - `< 1 min`
  - `N min`
  - `H h MM min` (con los minutos en 2 dígitos)
  - `D d H h`
- Centrado: los títulos, encabezados y celdas de tabla y los bloques de acciones. El texto dentro de los inputs y selects de Material se mantiene a la izquierda.
- **No hacer `git commit` ni `git push`: el usuario hace los commits.** Al final de cada tarea, listar los archivos cambiados.
- Comando de pruebas: `npx ng test --watch=false --browsers=ChromeHeadless`. Para un solo archivo, agregar `--include=<ruta del spec>`.

## Review Focus

1. **Término anterior al inicio** (desfase de reloj entre servicios): no se muestra la duración y el rango se muestra igual.
2. **Fecha inválida o nula en `processEndDate`**: se muestra `inicio → —` sin romper la fila.
3. **Proceso que cruza la medianoche o dura varios días**: el término lleva la fecha completa y la duración se muestra como `D d H h`.
4. **Soltar un archivo mientras se sube otro, o soltar varios archivos**: mientras se sube, el drop se ignora. Si se sueltan varios, se toma solo el primero y pasa por la misma validación.
5. **Código de estado desconocido** en los contadores: cuenta solo en "Total".

---

### Task 1: Estilos globales y `PageHeading`

**Files:**
- Create: `src/styles/_layout.scss`
- Modify: `src/styles.scss`. Hay que `@use './styles/layout'`, borrar `.page-title` y el comentario que menciona "Pizarra de Trabajo".
- Create: `src/app/shared/components/page-heading/page-heading.ts`, `page-heading.html`, `page-heading.scss`
- Test: `src/app/shared/components/page-heading/page-heading.spec.ts`

**Interfaces:**
- Produces: `<app-page-heading title="..." />`, con `title = input.required<string>()`. Muestra un `<h1>` y, si hay contexto, `<p class="page-heading__context">{{org}} · {{orch}}</p>` (de `ContextService.organization()?.name` / `orchestration()?.name`).
- Produces: clases globales:
  - `.surface-card`: blanco, `border-radius: 12px`, `box-shadow: 0 2px 10px rgba(37,41,46,.08)`, `overflow: hidden`.
  - `.surface-card__header`: padding de 12px, `font-weight: 600`, centrado, `border-bottom: 1px solid #eceef0`.
  - `.surface-card__body`: padding de 18px.
  - `.surface-card__actions`: flex centrado con gap de 10px, padding de 14px y borde superior.
  - `.data-table`: aplicada a `table[mat-table]`.
    - `th`: 11px, mayúsculas, `letter-spacing: .04em`, color `var(--brand-gray)`, fondo `#fafbfb`, negrita.
    - `th` y `td`: `text-align: center`.
    - `tr:hover td`: fondo `#fcf7f8`.
  - `.btn-secondary`: blanco, texto `var(--brand-gray)`, borde `#c9cdd1`. Reemplaza a `.btn-neutral`; hay que migrar sus usos.
  - `.btn-row`: `mat-stroked-button` con borde y texto `var(--brand-red)`, `min-width: 7rem`, alto de 2rem; cuando está deshabilitado, gris claro.

- [ ] **Step 1: Escribir el test `page-heading.spec.ts`**
  - `muestra el título`: `h1.textContent` es `'Procesos Actuales'`.
  - `muestra organización · orquestación cuando hay contexto`: tras `setContext({name:'ORG',...},{name:'m'})`, el texto contiene `'ORG · m'`.
  - `no muestra la línea de contexto sin contexto`: `.page-heading__context` es `null`.
- [ ] **Step 2:** Correr el spec. Esperado: FAIL (el componente no existe).
- [ ] **Step 3:** Implementar `PageHeading` (OnPush) y `_layout.scss`. Usar `grep -rn "btn-neutral\|page-title" src` para migrar los usos a `.btn-secondary` y `<app-page-heading>`.
- [ ] **Step 4:** Correr el spec. Esperado: PASS. Correr `npx ng build`. Esperado: sin errores.
- [ ] **Step 5:** Listar los archivos cambiados (sin commit).

### Task 2: Inicio / Término / Duración

**Files:**
- Modify: `src/app/core/models/batch-process.model.ts`. Agregar `processEndDate: string | null` a `BatchProcess`, mapeado como `dto.processEndDate ?? null`. Actualizar el comentario de `createdAt`, que hoy dice "Fecha del Procesamiento", a "Inicio del proceso".
- Create: `src/app/shared/utils/timespan.ts`
- Test: `src/app/shared/utils/timespan.spec.ts`
- Create: `src/app/shared/components/process-timespan/process-timespan.ts` (template inline o `.html` y `.scss`)
- Test: `src/app/shared/components/process-timespan/process-timespan.spec.ts`
- Modify: los fixtures de los specs que construyen `BatchProcess` (`workboard-page.spec.ts`, `search-page.spec.ts`, `batch-process.service.spec.ts`), agregando `processEndDate: null`.

**Interfaces:**
- Produces:
  - `formatDuration(ms: number): string`
  - `describeTimespan(start: string, end: string | null): { range: string; duration: string | null }`
  - `<app-process-timespan [start]="row.createdAt" [end]="row.processEndDate" />`, que muestra `range` y, si hay `duration`, una segunda línea `⏱ {{duration}}` con la clase `.timespan__duration`.

- [ ] **Step 1: Escribir los tests de `timespan.spec.ts`**
  - Las fechas se construyen en hora local (`new Date(2026, 11, 15, 10, 2).toISOString()`) para que el test no dependa de la zona horaria.
  - `formatDuration`:
    - `30_000` → `'< 1 min'`
    - `12*60_000` → `'12 min'`
    - `65*60_000` → `'1 h 05 min'`
    - `(2*24+3)*3_600_000` → `'2 d 3 h'`
  - `describeTimespan`, mismo día 10:02 a 10:14:
    - `range` = `'15/12/2026 10:02 → 10:14'`
    - `duration` = `'12 min'`
  - `describeTimespan`, de 15/12 23:50 a 16/12 00:10:
    - `range` = `'15/12/2026 23:50 → 16/12/2026 00:10'`
    - `duration` = `'20 min'`
  - `describeTimespan(start, null)`:
    - `range` = `'15/12/2026 10:02 → —'`
    - `duration` = `null`
  - `describeTimespan(start, 'no-es-fecha')` da el mismo resultado que con `null`.
  - Término anterior al inicio:
    - `range` = `'15/12/2026 10:02 → 09:58'`
    - `duration` = `null`
- [ ] **Step 2:** Correr el spec. Esperado: FAIL.
- [ ] **Step 3:** Implementar con `formatDate(value, 'dd/MM/yyyy HH:mm', 'en-US')` (de `@angular/common`). Para el término del mismo día local, usar `'HH:mm'`. Los cortes de `formatDuration` (con floor en cada unidad) son:
  - menos de 60 s;
  - menos de 60 min;
  - menos de 24 h;
  - el resto.
- [ ] **Step 4: Escribir el test `process-timespan.spec.ts`**
  - Con un término, el texto contiene `'→ 10:14'` y `'⏱ 12 min'`.
  - Sin término, el texto contiene `'→ —'` y no hay `.timespan__duration`.
- [ ] **Step 5:** Implementar el componente (OnPush, `computed` sobre `describeTimespan`; `white-space: nowrap` en el rango).
- [ ] **Step 6:** Correr los dos specs y el del modelo y servicio. Esperado: PASS.
- [ ] **Step 7:** Listar los archivos cambiados.

### Task 3: Procesos Actuales (pizarra)

**Files:**
- Create: `src/app/features/workboard/process-summary.ts`
- Test: `src/app/features/workboard/process-summary.spec.ts`
- Modify:
  - `workboard-page.html`, `.scss`, `.ts`, `workboard-page.spec.ts`
  - `src/app/app.routes.ts`: la ruta `workboard` lleva `title: 'Procesos Actuales'`.
  - `src/app/layout/header/header.ts`: la etiqueta del menú es `'Procesos Actuales'`.
  - `src/app/core/services/batch-process.service.ts`: el comentario de la línea 32.

**Interfaces:**
- Consumes: `PageHeading`, `ProcessTimespan` y las clases `.surface-card*`, `.data-table` y `.btn-row` (Tasks 1 y 2).
- Produces: `summarizeProcesses(list: readonly BatchProcess[]): { total: number; inProgress: number; finished: number; cancelled: number }`.

- [ ] **Step 1: Escribir el test de `process-summary.spec.ts`**
  - Para una lista con los estados 001, 002, 003, 004, 004, 005 y `'999'`, el resultado es `{ total: 7, inProgress: 3, finished: 2, cancelled: 1 }`.
  - Para una lista vacía, el resultado es todo en 0.
- [ ] **Step 2:** Correr el spec. Esperado: FAIL. Implementar. Correr. Esperado: PASS.
- [ ] **Step 3: Agregar los tests de la pizarra en `workboard-page.spec.ts`**
  - `muestra el título Procesos Actuales`
  - `muestra los contadores por estado`: con fixtures 001, 004 y 005, el texto de `.summary` contiene `'3'` junto a `Total`, y `1` junto a `En curso`, `Finalizados` y `Cancelados`. Consultar cada `.summary__item` por su etiqueta.
  - `muestra la columna Inicio / Término / Duración`: hay un `app-process-timespan` por fila y ningún encabezado dice `'Fecha del Procesamiento'`.
- [ ] **Step 4:** Correr el spec. Esperado: FAIL.
- [ ] **Step 5: Reescribir la plantilla**
  - Quitar `mat-expansion-panel` y `MatExpansionModule`.
  - `<app-page-heading title="Procesos Actuales" />`.
  - Enlace centrado `+ Nuevo Procesamiento` (`mat-flat-button`).
  - `<div class="summary">` con 4 `.summary__item`, cada uno con un número `<b>`, una etiqueta y un borde superior de 3px:
    - Total: `var(--border-color)`
    - En curso: `var(--brand-orange)`
    - Finalizados: `#2e6b1f`
    - Cancelados: `var(--brand-red)`
  - `summary = computed(() => summarizeProcesses(this.processes.hasValue() ? this.processes.value() : []))`.
  - La tabla va dentro de `.surface-card` con el header "Lista de Archivos Procesados" y la clase `.data-table`.
  - Encabezados de columna: `No.`, `Archivo`, `Registros`, `Inicio / Término /<br>Duración`, `Estado`, `Archivo procesado`, `Observaciones`.
  - La columna `createdAt` pasa a llamarse `timespan` en `displayedColumns`.
  - Los botones Salida y Ver Obs. usan `mat-stroked-button class="btn-row"`.
  - El nombre del archivo va en negrita, con ellipsis.
  - El orden de las filas no cambia.
- [ ] **Step 6:** Correr el spec. Esperado: PASS, incluidos los tests anteriores. Ajustar los que buscaban textos antiguos.
- [ ] **Step 7:** Listar los archivos cambiados.

### Task 4: Buscar Procesos

**Files:**
- Modify: `src/app/features/search/search-page.html`, `.scss`, `.ts`, `search-page.spec.ts`

**Interfaces:**
- Consumes: `PageHeading`, `ProcessTimespan`, `.surface-card*`, `.data-table` y `.btn-secondary`.

- [ ] **Step 1: Agregar el test `muestra Inicio / Término / Duración en los resultados`**
  - Tras una búsqueda con resultados, hay `app-process-timespan`.
  - Ningún `th` contiene `'Fecha del Procesamiento'`.
- [ ] **Step 2:** Correr el spec. Esperado: FAIL.
- [ ] **Step 3: Reescribir la plantilla**
  - `<app-page-heading title="Buscar Procesos" />`.
  - Tarjeta de filtros: header "Consulta de Archivos Procesados", el formulario en `__body` y el grid Bootstrap con `justify-content-center`. El pie `__actions` lleva "Limpiar" (`btn-secondary`) y "Buscar".
  - Tarjeta de resultados: header "Lista de Archivos Procesados", la tabla `.data-table` y el paginador.
  - La columna `createdAt` pasa a llamarse `timespan`, también dentro del `computed` `displayedColumns`.
  - Quitar `MatExpansionModule` si deja de usarse.
- [ ] **Step 4:** Correr el spec. Esperado: PASS, con los 8 tests anteriores intactos.
- [ ] **Step 5:** Listar los archivos cambiados.

### Task 5: Nuevo Procesamiento (Procesar y arrastrar y soltar)

**Files:**
- Modify: `src/app/features/new-process/new-process-page.html`, `.scss`, `.ts`, `new-process-page.spec.ts`

**Interfaces:**
- Produces, en el componente:
  - `private selectFile(file: File): Promise<void>`: el cuerpo actual de `onFileSelected` desde `const selection = ...`. `onFileSelected` queda solo leyendo el input y delegando.
  - `protected dragging = signal(false)`
  - `protected onDragOver(event: DragEvent): void`: hace `preventDefault`; si `!uploading()`, `dragging.set(true)`.
  - `protected onDragLeave(): void`
  - `protected onDrop(event: DragEvent): Promise<void>`: hace `preventDefault` y `dragging.set(false)`. Si `uploading()`, termina. Si no, toma `event.dataTransfer?.files[0]` y llama a `selectFile`.

- [ ] **Step 1: Actualizar `new-process-page.spec.ts`**
  - Renombrar `finishButton` a `processButton`. Busca el texto `'Procesar'`.
  - Renombrar los textos de los tests de "Finalizar" a "Procesar".
- [ ] **Step 2: Agregar tests de arrastrar y soltar**
  - Helper `dropFile(files: File[])`: crea un `DataTransfer`, despacha `new DragEvent('drop', { dataTransfer })` sobre `.dropzone` y llama a `settle`.
  - `acepta un archivo soltado y cuenta sus registros`: el texto contiene `'clientes.csv'` y `'2 registros'`, y `processButton().disabled` es false.
  - `valida el archivo soltado igual que el elegido`: con `datos.xlsx`, el texto contiene `'El archivo debe estar en formato csv o txt.'`.
  - `si se sueltan varios archivos toma solo el primero`: con `[a.csv, b.csv]`, el texto contiene `'a.csv'` y no `'b.csv'`.
  - `ignora archivos soltados mientras se sube`: en este test, `submit` devuelve un `Subject` sin completar. Tras pulsar Procesar se suelta `otro.csv`, y el texto no contiene `'otro.csv'`.
- [ ] **Step 3:** Correr el spec. Esperado: FAIL.
- [ ] **Step 4: Reescribir la plantilla**
  - `<app-page-heading title="Nuevo Procesamiento" />`.
  - Una `.surface-card` centrada (`max-width: 560px; margin: 0 auto`).
  - `.dropzone`: borde de 2px discontinuo `#c9cdd1`, radio de 10px y fondo `#fafbfb`. Con `[class.dropzone--active]="dragging()"`, el borde pasa a `var(--brand-red)`. Lleva los eventos `(dragover)`, `(dragleave)` y `(drop)`. Contenido:
    - `mat-icon upload_file`;
    - "Arrastra tu archivo aquí", "o" y el botón "Seleccionar archivo" (`btn-secondary`);
    - "Formato csv o txt".
  - Bajo la zona va la ficha del archivo, con el nombre, el tamaño, los registros o "contando registros…" y el botón para eliminar. Si no hay archivo, "Ningún archivo seleccionado".
  - Después, el error, los requisitos (lista centrada, sin viñetas) y el progreso de subida.
  - El pie `__actions` lleva "Regresar" (`btn-secondary`) y "Procesar".
- [ ] **Step 5:** Correr el spec. Esperado: PASS, con todos los tests.
- [ ] **Step 6:** Listar los archivos cambiados.

### Task 6: Diálogo de contexto, página de error y documentación

**Files:**
- Modify:
  - `src/app/features/context-selector/context-selector-dialog.html` y `.scss`: título y acciones centrados (`mat-dialog-actions align="center"`), y "Cancelar" con `btn-secondary`.
  - `src/app/features/error/error-page.html` y `.scss`: contenido en una `.surface-card` centrada (`max-width: 480px`), con "Volver al inicio".
  - `docs/PROJECT-CONTEXT.md` (líneas ~49, 119, 163-167, 203, 251, 468-469), `README.md:51` y `.github/copilot-instructions.md` si menciona la pizarra o "Finalizar". Hay que cambiar:
    - "Pizarra de Trabajo" por "Procesos Actuales";
    - "Finalizar" por "Procesar";
    - la descripción de las columnas (Inicio / Término / Duración con `createdAt` → `processEndDate`), los contadores y el arrastrar y soltar.

- [ ] **Step 1:** Aplicar los cambios. El spec del diálogo existente debe seguir pasando.
- [ ] **Step 2:** Correr `npx ng test --watch=false --browsers=ChromeHeadless`. Esperado: todo en verde.
- [ ] **Step 3:** Correr `npx ng build`. Esperado: sin errores ni avisos de presupuesto nuevos.
- [ ] **Step 4:** Revisión visual con `npm run mock:api` y `npm run start:mock`. Recorrer las cuatro pantallas a 1366px y 1920px y confirmar que no hay scroll horizontal en Procesos Actuales a 1366px.
- [ ] **Step 5:** Listar todos los archivos cambiados en el trabajo completo.
