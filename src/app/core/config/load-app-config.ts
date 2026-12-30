import { environment } from '@env/environment';

import { AppConfig } from './app-config';
import { requestPortalSession } from './liferay-handshake';

/** Quita el prefijo "Bearer " por si se pegó el header completo en token.json. */
export function normalizeToken(token: string): string {
  return token.trim().replace(/^Bearer\s+/i, '');
}

/**
 * Obtiene dominio del backend y token antes de iniciar Angular.
 * - Modo local (ng serve con token en token.json): usa environment.
 * - Modo portal (Liferay): el portal entrega backendDomain + token (ver liferay-handshake.ts).
 */
export async function loadAppConfig(): Promise<AppConfig> {
  const localToken = normalizeToken(environment.token);

  if (!environment.production) {
    if (!localToken) {
      console.warn('[config] token.json está vacío: las llamadas al backend responderán 401.');
    }
    console.info('[config] Modo local.');
    return {
      apiBaseUrl: environment.apiBaseUrl,
      token: localToken,
      filesBaseUrl: environment.filesBaseUrl,
      mftUploadProxies: environment.mftUploadProxies,
      mftFolderOverride: environment.mftFolderOverride,
    };
  }

  return loadFromLiferay();
}

/** Modo portal: backendDomain y token vienen del intercambio con Liferay (ver liferay-handshake.ts). */
async function loadFromLiferay(): Promise<AppConfig> {
  console.info('[config] Modo portal (Liferay).');
  const session = await requestPortalSession();
  if (!session) {
    console.warn('[config] Sin sesión del portal: las llamadas al backend responderán 401.');
  }
  return {
    apiBaseUrl: session?.backendDomain ?? '',
    token: normalizeToken(session?.token ?? ''),
    filesBaseUrl: environment.filesBaseUrl,
    mftUploadProxies: environment.mftUploadProxies,
    mftFolderOverride: environment.mftFolderOverride,
  };
}
