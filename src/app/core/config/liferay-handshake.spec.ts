import {
  buildTokenUrl,
  fetchPortalToken,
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

function postFromParent(data: unknown): void {
  window.dispatchEvent(new MessageEvent('message', { data }));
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
      void requestPortalSession({ fetchFn: jest.fn(), readyDelayMs: 4000, timeoutMs: 60000 });

      jest.advanceTimersByTime(3999);
      expect(postMessage).not.toHaveBeenCalled();
      jest.advanceTimersByTime(1);
      expect(postMessage).toHaveBeenCalledWith('AngularAppReady', '*');
      postMessage.mockRestore();
    });

    it('resuelve con backendDomain (sin "/" final) y el token del portal', async () => {
      const fetchFn = jest.fn().mockResolvedValue(okResponse({ token: '{"access_token":"AT"}' }));
      const session = requestPortalSession({ fetchFn, readyDelayMs: 0, timeoutMs: 60000 });

      postFromParent({ ...message, backendDomain: `${message.backendDomain}/` });

      await expect(session).resolves.toEqual({ backendDomain: message.backendDomain, token: 'AT' });
    });

    it('ignora mensajes que no tienen la forma del portal y usa solo el primero válido', async () => {
      const fetchFn = jest.fn().mockResolvedValue(okResponse({ token: '{"access_token":"AT"}' }));
      const session = requestPortalSession({ fetchFn, readyDelayMs: 0, timeoutMs: 60000 });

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
      const session = requestPortalSession({ fetchFn, readyDelayMs: 0, timeoutMs: 60000 });

      postFromParent(message);

      await expect(session).resolves.toBeNull();
    });

    it('resuelve null si el portal no responde a tiempo', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => undefined);
      const session = requestPortalSession({ fetchFn: jest.fn(), readyDelayMs: 0, timeoutMs: 20000 });

      jest.advanceTimersByTime(20000);

      await expect(session).resolves.toBeNull();
    });
  });
});
