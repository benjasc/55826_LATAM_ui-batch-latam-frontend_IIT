import { InjectionToken } from '@angular/core';

/** Configuración de ejecución, resuelta en main.ts antes de iniciar Angular. */
export interface AppConfig {
  /**
   * Dominio del backend que se antepone a las rutas del API.
   * Local: '' (proxy de ng serve). Liferay: el backendDomain que entrega el portal.
   */
  apiBaseUrl: string;
  /** Token Bearer para el backend. */
  token: string;
  /**
   * URL base de la API de Files.com (MFT). Es una ruta del MISMO dominio de la UI ('/mft-api'):
   * el navegador no puede llamar a Files.com directo (CORS), así que el servidor de la UI la reenvía
   * (ng serve en local, nginx en los ambientes). '' = rutas relativas al mock.
   */
  filesBaseUrl: string;
  /**
   * Proxies para la URL de subida (upload_uri), por el mismo motivo (CORS). Según la carpeta, Files.com
   * entrega una URL de S3 (s3.amazonaws.com) o de su propio servidor (files.<ambiente>.../integrations/...).
   * Si la upload_uri es de `host`, se reescribe a `path` + ruta + query. Lista vacía = usar la URL tal cual (mock).
   */
  mftUploadProxies: MftUploadProxy[];
  /** Carpeta destino fija en Files.com (pruebas). '' = interconnect/{orquestación}/inbound. */
  mftFolderOverride: string;
}

export interface MftUploadProxy {
  /** Host de la upload_uri que entrega Files.com, por ejemplo s3.amazonaws.com. */
  host: string;
  /** Ruta del mismo dominio de la UI que reenvía a ese host, por ejemplo /mft-storage. */
  path: string;
}

export const APP_CONFIG = new InjectionToken<AppConfig>('APP_CONFIG');
