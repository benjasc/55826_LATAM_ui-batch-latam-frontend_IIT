# UI Batch LATAM (frontend)

Interfaz web de **Batch Management LATAM** (Equifax). Se abre dentro de Liferay y permite elegir organización y orquestación, cargar archivos CSV para procesamiento batch vía MFT, ver el estado de los procesos y buscarlos por fecha.

> 📄 **Contexto completo, decisiones y lo que queda por hacer:** [`docs/PROJECT-CONTEXT.md`](docs/PROJECT-CONTEXT.md)
> 🤖 **Convenciones para asistentes de IA:** [`.github/copilot-instructions.md`](.github/copilot-instructions.md)

## Stack
Angular 20 (standalone, signals) · Angular Material 20 (M3) · grid y utilidades de Bootstrap 5.3 · RxJS 7.8 · Jest (como 10490)

## Requisitos
- **Node 22.15 o superior** (probado con 24.18). `npm start` usa `--use-system-ca` para confiar en los certificados de Windows (inspección SSL de la red corporativa), y esa opción no existe en versiones anteriores.
- Angular CLI 20: `npm install -g @angular/cli@20` (opcional; también funciona `npx ng`)

## Uso
```bash
npm install               # crea token.json vacío si no existe
npm start                 # http://localhost:4200 (proxy /ui-batch-ic-backend → localhost:8080/ui-batch-latam-backend)
npm test                  # pruebas unitarias (Jest + cobertura: coverage/lcov.info y test-report.xml para Sonar)
ng build                  # build de producción → dist/ui-batch-latam-frontend
```
> **Usa `npm start`, no `ng serve` directo.** `npm start` arranca Node con `--use-system-ca` para que el proxy hacia S3 (subida a MFT) funcione en la red corporativa. Con `ng serve` directo, la subida falla con `self-signed certificate in certificate chain`.
>
> La carpeta MFT de pruebas es `interconnect/produbanco-iv/inbound` (`mftFolderOverride`). Ver la §11 de `docs/PROJECT-CONTEXT.md`.

## Token y backend en local
1. Levanta el backend `ui-batch-latam-backend` en `http://localhost:8080`.
2. Pega tu token en **`token.json`** (raíz del proyecto), entre comillas: `"eyJhbGciOi..."`.
   - El archivo está en `.gitignore`. **Nunca lo subas.**
   - Si cambias el token con `npm start` corriendo, la app se recarga sola.
3. `npm start`.

## Backend simulado (sin el backend real)
`mock-api/` contiene un servidor Node sin dependencias. Escucha en el puerto 8080 como el backend real y responde con los JSON de `mock-api/data/`.

```bash
npm run mock:api          # terminal 1: mock en :8080 (2 s de demora para ver la carga)
npm run start:mock        # terminal 2: la UI, con Files.com (MFT) también simulado
```
- **`npm start` en vez de `npm run start:mock`**: la UI usa el mock para el backend, pero sube el archivo al **Files.com real de UAT**.
- **Sin demora**: `$env:MOCK_DELAY_MS=0; npm run mock:api` (PowerShell).
- **Token**: igual que el backend real, responde 401 si no hay token. En `token.json` sirve cualquier texto, por ejemplo `"local"`.
- **Endpoints simulados**: `organizations`, `listall`, `batch-processes`, `mft/session` y Files.com (`begin_upload`, la URL de subida y `end`, en partes de 1 MB).
  - Los procesos creados se guardan en memoria mientras el mock esté corriendo.
  - Los datos iniciales están en `mock-api/data/batch-processes.json`. Para ver datos, elige ECICBANCOBOLIVARIANO → modelobolivariano.
- **Endpoints nuevos**: se agregan en `ROUTES` de `mock-api/server.mjs`.

## Estado
- **Integrado con el backend**:
  - selección de organización y orquestación (`GET /api/organizations`);
  - Procesos Actuales (`GET /api/listall`);
  - creación de procesos: subida del archivo a MFT (Files.com) y luego `POST /api/batch-processes`;
  - Buscar Procesos (`POST /api/batch-processes/search`, `GET /api/batch-processes/users`).
- **Con datos de prueba**: las descargas de Salida / Ver Obs.
- **Pendiente**:
  - handshake con Liferay;
  - integración HTTP del resto de las pantallas y MFT;
  - interceptores de errores y guard de roles;
  - Jest, ESLint, Docker, nginx y Jenkins.

Ver la §8 del documento de contexto.

**Datos de prueba**: en `src/environments/environment.development.ts`, `mockAdmin: true` hace que el usuario demo sea administrador. Ponlo en `false` para probar como usuario normal.
