import {
  buildTokenUrl,
  fetchPortalToken,
  getParentOrigin,
  isLiferayMessage,
  LiferayMessage,
  requestPortalSession,
} from './liferay-handshake';

const message: LiferayMessage = {
  backendDomain: 'https://dev-iclatam.npe.intl.ca-nane1.gcp.efx',
  serverName: 'portal.equifax.com',
  serverPort: '443',
  isSecure: true,
  snu: 'user 1',
  sessionId: 'abc',
  otk: 'x&y',
};

function okResponse(body: unknown): Response {
  return { ok: true, status: 200, json: () => Promise.resolve(body) } as Response;
}

const PORTAL_ORIGIN = 'https://portal.equifax.com';

function postFromParent(data: unknown, origin = PORTAL_ORIGIN): void {
  window.dispatchEvent(new MessageEvent('message', { data, origin }));
}

describe('liferay-handshake', () => {
  describe('buildTokenUrl', () => {
    it('omite el puerto 443 en https y codifica los parámetros', () => {
      expect(buildTokenUrl(message)).toBe(
        'https://portal.equifax.com/o/get_token?snu=user+1&sessionId=abc&otk=x%26y',
      );
    });

    it('incluye el puerto cuando no es https en 443', () => {
      expect(buildTokenUrl({ ...message, isSecure: false, serverPort: '8080' })).toBe(
        'http://portal.equifax.com:8080/o/get_token?snu=user+1&sessionId=abc&otk=x%26y',
      );
    });
  });

  describe('isLiferayMessage', () => {
    it('acepta el mensaje del portal', () => {
      expect(isLiferayMessage(message)).toBe(true);
    });

    it.each([null, 'AngularAppReady', {}, { serverName: 'x' }])('rechaza %p', (data) => {
      expect(isLiferayMessage(data)).toBe(false);
    });
  });

  describe('getParentOrigin', () => {
    function fakeWindow(referrer: string, ancestorOrigins?: string[]): Window {
      return {
        location: { ancestorOrigins: ancestorOrigins as unknown as DOMStringList },
        document: { referrer },
      } as unknown as Window;
    }

    it('usa location.ancestorOrigins cuando existe', () => {
      expect(getParentOrigin(fakeWindow('https://otro.com/x', [PORTAL_ORIGIN]))).toBe(PORTAL_ORIGIN);
    });

    it('usa el origen de document.referrer si no hay ancestorOrigins', () => {
      expect(getParentOrigin(fakeWindow(`${PORTAL_ORIGIN}/web/guest/batch?x=1`))).toBe(PORTAL_ORIGIN);
    });

    it('devuelve "" si no hay referrer o no es una URL válida', () => {
      expect(getParentOrigin(fakeWindow(''))).toBe('');
      expect(getParentOrigin(fakeWindow('no-es-url'))).toBe('');
    });
  });

  describe('fetchPortalToken', () => {
    it('devuelve el access_token del JSON que viene como texto en "token"', async () => {
      const fetchFn = jest
        .fn()
        .mockResolvedValue(okResponse({ token: JSON.stringify({ access_token: 'AT', refresh_token: 'RT' }) }));

      await expect(fetchPortalToken(message, fetchFn)).resolves.toBe('AT');
      expect(fetchFn).toHaveBeenCalledWith(buildTokenUrl(message), { method: 'GET' });
    });

    it('falla si la respuesta HTTP no es ok', async () => {
      const fetchFn = jest.fn().mockResolvedValue({ ok: false, status: 401 } as Response);
      await expect(fetchPortalToken(message, fetchFn)).rejects.toThrow('401');
    });

    it('falla si no viene access_token', async () => {
      const fetchFn = jest.fn().mockResolvedValue(okResponse({ token: '{}' }));
      await expect(fetchPortalToken(message, fetchFn)).rejects.toThrow('access_token');
    });
  });

  describe('requestPortalSession', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => {
      // Vence el timeout de cualquier intercambio pendiente para que su listener no afecte a la siguiente prueba.
      jest.spyOn(console, 'error').mockImplementation(() => undefined);
      jest.runOnlyPendingTimers();
      jest.useRealTimers();
      jest.restoreAllMocks();
    });

    it('avisa al portal con AngularAppReady después del retardo', () => {
      const postMessage = jest.spyOn(window.parent, 'postMessage').mockImplementation(() => undefined);
      void requestPortalSession({ fetchFn: jest.fn(), readyDelayMs: 4000, timeoutMs: 60000, parentOrigin: PORTAL_ORIGIN });

      jest.advanceTimersByTime(3999);
      expect(postMessage).not.toHaveBeenCalled();
      jest.advanceTimersByTime(1);
      expect(postMessage).toHaveBeenCalledWith('AngularAppReady', PORTAL_ORIGIN);
      postMessage.mockRestore();
    });

    it('resuelve con backendDomain (sin "/" final) y el token del portal', async () => {
      const fetchFn = jest.fn().mockResolvedValue(okResponse({ token: '{"access_token":"AT"}' }));
      const session = requestPortalSession({ fetchFn, readyDelayMs: 0, timeoutMs: 60000, parentOrigin: PORTAL_ORIGIN });

      postFromParent({ ...message, backendDomain: `${message.backendDomain}/` });

      await expect(session).resolves.toEqual({ backendDomain: message.backendDomain, token: 'AT' });
    });

    it('ignora mensajes que no tienen la forma del portal y usa solo el primero válido', async () => {
      const fetchFn = jest.fn().mockResolvedValue(okResponse({ token: '{"access_token":"AT"}' }));
      const session = requestPortalSession({ fetchFn, readyDelayMs: 0, timeoutMs: 60000, parentOrigin: PORTAL_ORIGIN });

      postFromParent('otro-mensaje');
      postFromParent({ type: 'webpackOk' });
      expect(fetchFn).not.toHaveBeenCalled();

      postFromParent(message);

      postFromParent(message);
      await expect(session).resolves.toEqual({ backendDomain: message.backendDomain, token: 'AT' });
      expect(fetchFn).toHaveBeenCalledTimes(1);
    });

    it('resuelve null si falla la obtención del token', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => undefined);
      const fetchFn = jest.fn().mockRejectedValue(new Error('red'));
      const session = requestPortalSession({ fetchFn, readyDelayMs: 0, timeoutMs: 60000, parentOrigin: PORTAL_ORIGIN });

      postFromParent(message);

      await expect(session).resolves.toBeNull();
    });

    it('resuelve null si el portal no responde a tiempo', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => undefined);
      const session = requestPortalSession({
        fetchFn: jest.fn(),
        readyDelayMs: 0,
        timeoutMs: 20000,
        parentOrigin: PORTAL_ORIGIN,
      });

      jest.advanceTimersByTime(20000);

      await expect(session).resolves.toBeNull();
    });

    it('ignora mensajes de un origen distinto al del portal', async () => {
      const fetchFn = jest.fn().mockResolvedValue(okResponse({ token: '{"access_token":"AT"}' }));
      const session = requestPortalSession({ fetchFn, readyDelayMs: 0, timeoutMs: 60000, parentOrigin: PORTAL_ORIGIN });

      postFromParent(message, 'https://malicioso.com');
      expect(fetchFn).not.toHaveBeenCalled();

      postFromParent(message);
      await expect(session).resolves.toEqual({ backendDomain: message.backendDomain, token: 'AT' });
    });

    it('resuelve null sin avisar al portal si no se conoce su origen', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => undefined);
      const postMessage = jest.spyOn(window.parent, 'postMessage').mockImplementation(() => undefined);
      const fetchFn = jest.fn();

      const session = requestPortalSession({ fetchFn, readyDelayMs: 0, timeoutMs: 60000, parentOrigin: '' });
      postFromParent(message, '');

      await expect(session).resolves.toBeNull();
      jest.advanceTimersByTime(60000);
      expect(postMessage).not.toHaveBeenCalled();
      expect(fetchFn).not.toHaveBeenCalled();
    });
  });
});
