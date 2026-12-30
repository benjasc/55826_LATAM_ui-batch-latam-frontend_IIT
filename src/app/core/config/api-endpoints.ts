/**
 * Prefijo de todas las rutas del backend ui-batch-latam-backend.
 * Es la ruta PÚBLICA: en npe el ingress lo publica en /ui-batch-ic-backend/ (el slot de la app vieja),
 * aunque el context-path del backend sea /ui-batch-latam-backend. En local, proxy.config.json traduce
 * /ui-batch-ic-backend → /ui-batch-latam-backend (backend local y mock-api).
 */
export const API_PREFIX = '/ui-batch-ic-backend/api';

/** Rutas del backend (relativas; el interceptor antepone el dominio de APP_CONFIG). */
export const API = {
  /** GET: organizaciones del usuario con sus orquestaciones. */
  organizations: `${API_PREFIX}/organizations`,
  /** GET: procesos batch del usuario (headers organization/orchestration). */
  listAll: `${API_PREFIX}/listall`,
  /** POST: crea un proceso batch { fileName, uniqueFileName, recordsQuantity } (headers organization/orchestration). */
  batchProcesses: `${API_PREFIX}/batch-processes`,
  /** POST: busca procesos { startDate, endDate, allUsers?, userId?, timeZone } (headers organization/orchestration). */
  searchProcesses: `${API_PREFIX}/batch-processes/search`,
  /** GET: usuarios con procesos en la organización/orquestación, para el selector del admin (solo admin). */
  batchUsers: `${API_PREFIX}/batch-processes/users`,
  /** GET: API key de Files.com (respuesta en texto plano) para subir el archivo a MFT. */
  mftSession: `${API_PREFIX}/mft/session`,
} as const;
