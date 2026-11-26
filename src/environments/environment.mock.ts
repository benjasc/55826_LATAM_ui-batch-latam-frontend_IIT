// Configuración con backend simulado (npm run start:mock + npm run mock:api).
// Igual que development, pero Files.com también es simulado por mock-api (rutas relativas vía proxy).
import token from '../../token.json';

import { Environment } from './environment.model';

export const environment: Environment = {
  production: false,
  apiBaseUrl: '',
  token,
  /** Vacío: /api/rest/v1/** y /mock-files-storage/** van por el proxy al mock (localhost:8080). */
  filesBaseUrl: '',
  mftStorageProxy: null,
  mftFolderOverride: '',
  mockAdmin: true,
};
