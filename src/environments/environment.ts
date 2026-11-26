// Configuración de producción (ng build).
import { Environment } from './environment.model';

export const environment: Environment = {
  production: true,
  /** En producción el dominio del backend lo entrega Liferay al iniciar la app. */
  apiBaseUrl: '',
  /** En producción el token lo entrega Liferay. */
  token: '',
  /**
   * Files.com se llama a través del nginx de la UI (mismo dominio, sin CORS). El destino real
   * (https://files.<ambiente>.latam.equifax.com) se configura en nginx por ambiente (ver nginx/mft-proxy.conf.template).
   */
  filesBaseUrl: '/mft-api',
  /** TODO: agregar el host de Files.com del ambiente (files.<ambiente>.latam.equifax.com → /mft-api) con la configuración en tiempo de ejecución. */
  mftUploadProxies: [{ host: 's3.amazonaws.com', path: '/mft-storage' }],
  mftFolderOverride: '',
  mockAdmin: false,
};
