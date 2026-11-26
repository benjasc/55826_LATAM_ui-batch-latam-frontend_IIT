export interface Environment {
  production: boolean;
  /** Dominio del backend usado en modo local. */
  apiBaseUrl: string;
  /** Token usado en modo local (token.json). */
  token: string;
  /**
   * URL base de Files.com (MFT) del ambiente, por ejemplo https://files.uat.latam.equifax.com.
   * Vacío = rutas relativas (modo mock: el proxy de ng serve las envía al backend simulado).
   */
  filesBaseUrl: string;
  /**
   * Carpeta destino fija en Files.com para pruebas (sin "/" inicial).
   * Vacío = carpeta por orquestación: interconnect/{orquestación}/inbound.
   */
  mftFolderOverride: string;
  /** Solo para datos de prueba: el usuario demo tiene rol de administrador. */
  mockAdmin: boolean;
}
