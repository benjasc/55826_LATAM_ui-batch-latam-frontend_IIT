export interface Environment {
  production: boolean;
  /** Dominio del backend usado en modo local. */
  apiBaseUrl: string;
  /** Token usado en modo local (token.json). */
  token: string;
  /**
   * URL base de la API de Files.com (MFT): ruta del mismo dominio que reenvía el servidor de la UI ('/mft-api').
   * Vacío = rutas relativas (modo mock: el proxy de ng serve las envía al backend simulado).
   */
  filesBaseUrl: string;
  /** Proxies de la URL de subida (host de la upload_uri → ruta del mismo dominio). [] = usarla tal cual (mock). */
  mftUploadProxies: { host: string; path: string }[];
  /**
   * Carpeta destino fija en Files.com para pruebas (sin "/" inicial).
   * Vacío = carpeta por orquestación: interconnect/{orquestación}/inbound.
   */
  mftFolderOverride: string;
  /** Solo para datos de prueba: el usuario demo tiene rol de administrador. */
  mockAdmin: boolean;
}
