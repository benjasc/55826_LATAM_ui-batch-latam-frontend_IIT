// Configuración local (npm start): backend en localhost:8080 y Files.com de UAT.
import token from '../../token.json';

import { Environment } from './environment.model';

export const environment: Environment = {
  production: false,
  /**
   * Vacío = misma URL de ng serve (http://localhost:4200). proxy.config.json reenvía
   * /ui-batch-ic-backend/** al backend local (http://localhost:8080), traduciendo la ruta a /ui-batch-latam-backend.
   */
  apiBaseUrl: '',
  /** Token de prueba leído de token.json (raíz del proyecto, ignorado por git). */
  token,
  /**
   * Files.com (MFT) de UAT a través del proxy de ng serve (proxy.config.json):
   * /mft-api → https://files.uat.latam.equifax.com y /mft-storage → https://s3.amazonaws.com.
   * El navegador no puede llamarlos directo por CORS.
   */
  filesBaseUrl: '/mft-api',
  /**
   * Según la carpeta, la URL de subida es del propio Files.com (/integrations/...) o de S3.
   * Ambas se reenvían por el proxy de ng serve.
   */
  mftUploadProxies: [
    { host: 'files.uat.latam.equifax.com', path: '/mft-api' },
    { host: 's3.amazonaws.com', path: '/mft-storage' },
  ],
  /**
   * TODO: carpeta de prueba. Luego: vacío → interconnect/{orquestación}/inbound.
   * No usar interconnect/produbanco/inbound: tiene remote_server_mount y el archivo no se ve en Files.com.
   */
  mftFolderOverride: 'interconnect/produbanco-iv/inbound',
  /** Solo para datos de prueba: true = el usuario demo es LATAM_UI_BATCH_ADMIN. */
  mockAdmin: true,
};
