/**
 * Intercambio con el portal Liferay (Decision Portal), igual que src/main.ts de 10490 (interconnect):
 * 1. La app avisa al portal con postMessage('AngularAppReady') a los 4 s.
 * 2. El portal responde con un mensaje que trae backendDomain y los datos de sesión (snu, sessionId, otk...).
 * 3. Con esos datos se pide el token a /o/get_token del portal; la respuesta trae en "token" un JSON
 *    (como texto) con access_token y refresh_token.
 * A diferencia de 10490, el aviso se envía solo al origen del portal y solo se aceptan mensajes de ese
 * origen (regla de seguridad de Sonar). El origen se obtiene del navegador, sin hosts escritos en el código.
 */

/** Mensaje que envía el portal (configuración "Access Portal IFrame"). */
export interface LiferayMessage {
  backendDomain?: string;
  serverName: string;
  serverPort: string | number;
  isSecure: boolean;
  snu: string;
  sessionId: string;
  otk: string;
}

export interface PortalSession {
  backendDomain: string;
  token: string;
}

export interface PortalSessionOptions {
  fetchFn?: typeof fetch;
  /** Espera antes de avisar al portal (10490 usa 4 s). */
  readyDelayMs?: number;
  /** Si el portal no responde en este tiempo, la app inicia sin sesión en vez de quedar en blanco. */
  timeoutMs?: number;
  /** Origen del portal (por defecto getParentOrigin()). */
  parentOrigin?: string;
}

const READY_MESSAGE = 'AngularAppReady';
const DEFAULT_READY_DELAY_MS = 4000;
const DEFAULT_TIMEOUT_MS = 30000;

/**
 * Origen de la página que contiene el iframe (el portal): location.ancestorOrigins (Chrome/Edge) o, si no
 * existe, el origen de document.referrer. '' si no se puede determinar.
 */
export function getParentOrigin(win: Window = window): string {
  const ancestor = win.location.ancestorOrigins?.[0];
  if (ancestor) {
    return ancestor;
  }
  try {
    return win.document.referrer ? new URL(win.document.referrer).origin : '';
  } catch {
    return '';
  }
}

export function isLiferayMessage(data: unknown): data is LiferayMessage {
  if (!data || typeof data !== 'object') {
    return false;
  }
  const m = data as Partial<LiferayMessage>;
  return !!m.serverName && m.serverPort != null && !!m.snu && !!m.sessionId && !!m.otk;
}

/** URL de /o/get_token del portal (sin puerto cuando es https en 443, como en 10490). */
export function buildTokenUrl(m: LiferayMessage): string {
  const protocol = m.isSecure ? 'https' : 'http';
  const port = m.isSecure && String(m.serverPort) === '443' ? '' : `:${m.serverPort}`;
  const query = new URLSearchParams({ snu: m.snu, sessionId: m.sessionId, otk: m.otk });
  return `${protocol}://${m.serverName}${port}/o/get_token?${query.toString()}`;
}

/** Pide el token al portal y devuelve el access_token. */
export async function fetchPortalToken(m: LiferayMessage, fetchFn: typeof fetch = fetch): Promise<string> {
  const response = await fetchFn(buildTokenUrl(m), { method: 'GET' });
  if (!response.ok) {
    throw new Error(`get_token respondió HTTP ${response.status}`);
  }
  const body: { token?: string | { access_token?: string } } = await response.json();
  const tokenData = typeof body.token === 'string' ? JSON.parse(body.token) : body.token;
  const accessToken: unknown = tokenData?.access_token;
  if (typeof accessToken !== 'string' || !accessToken) {
    throw new Error('La respuesta de get_token no trae access_token.');
  }
  return accessToken;
}

/**
 * Hace el intercambio con el portal. Resuelve null si falla o si el portal no responde a tiempo:
 * la app inicia igual y las llamadas al backend responderán 401.
 */
export function requestPortalSession(options: PortalSessionOptions = {}): Promise<PortalSession | null> {
  const fetchFn = options.fetchFn ?? fetch.bind(window);
  const readyDelayMs = options.readyDelayMs ?? DEFAULT_READY_DELAY_MS;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const parentOrigin = options.parentOrigin ?? getParentOrigin();

  if (!parentOrigin) {
    console.error('[config] No se pudo determinar el origen del portal (¿la app no está dentro de Liferay?).');
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    let readyTimer: ReturnType<typeof setTimeout> | undefined;
    let timeoutTimer: ReturnType<typeof setTimeout> | undefined;

    const finish = (session: PortalSession | null): void => {
      clearTimeout(readyTimer);
      clearTimeout(timeoutTimer);
      resolve(session);
    };

    const onMessage = (event: MessageEvent): void => {
      if (event.origin !== parentOrigin || !isLiferayMessage(event.data)) {
        return;
      }
      // Solo se usa el primer mensaje válido del portal.
      window.removeEventListener('message', onMessage);
      const data = event.data;
      clearTimeout(timeoutTimer);
      fetchPortalToken(data, fetchFn)
        .then((token) => finish({ backendDomain: (data.backendDomain ?? '').replace(/\/+$/, ''), token }))
        .catch((error: unknown) => {
          console.error('[config] No se pudo obtener el token del portal:', error);
          finish(null);
        });
    };

    window.addEventListener('message', onMessage);

    readyTimer = setTimeout(() => window.parent.postMessage(READY_MESSAGE, parentOrigin), readyDelayMs);
    timeoutTimer = setTimeout(() => {
      window.removeEventListener('message', onMessage);
      console.error(`[config] El portal no envió la configuración en ${timeoutMs} ms.`);
      finish(null);
    }, timeoutMs);
  });
}
