import { environment } from '@env/environment';
import { Environment } from '@env/environment.model';

import { requestPortalSession } from './liferay-handshake';
import { loadAppConfig, normalizeToken } from './load-app-config';

jest.mock('@env/environment', () => ({
  environment: {
    production: false,
    apiBaseUrl: 'http://localhost:4200',
    token: '',
    filesBaseUrl: '/mft-api',
    mftUploadProxies: [{ host: 's3.amazonaws.com', path: '/mft-storage' }],
    mftFolderOverride: '',
    mockAdmin: false,
  },
}));
jest.mock('./liferay-handshake', () => ({ requestPortalSession: jest.fn() }));

/** environment simulado: cada prueba ajusta production y token. */
const mockEnvironment = environment as Environment;

const requestPortalSessionMock = requestPortalSession as jest.MockedFunction<typeof requestPortalSession>;

describe('loadAppConfig', () => {
  beforeEach(() => {
    jest.spyOn(console, 'info').mockImplementation(() => undefined);
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    requestPortalSessionMock.mockReset();
  });

  it('normalizeToken quita espacios y el prefijo "Bearer "', () => {
    expect(normalizeToken('  Bearer abc ')).toBe('abc');
    expect(normalizeToken('abc')).toBe('abc');
  });

  describe('modo local', () => {
    beforeEach(() => {
      mockEnvironment.production = false;
    });

    it('usa el dominio y el token de environment', async () => {
      mockEnvironment.token = 'Bearer local-token';

      await expect(loadAppConfig()).resolves.toEqual({
        apiBaseUrl: 'http://localhost:4200',
        token: 'local-token',
        filesBaseUrl: '/mft-api',
        mftUploadProxies: mockEnvironment.mftUploadProxies,
        mftFolderOverride: '',
      });
      expect(requestPortalSessionMock).not.toHaveBeenCalled();
    });

    it('avisa si token.json está vacío', async () => {
      mockEnvironment.token = '';

      await expect(loadAppConfig()).resolves.toMatchObject({ token: '' });
      expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('token.json'));
    });
  });

  describe('modo portal (Liferay)', () => {
    beforeEach(() => {
      mockEnvironment.production = true;
      mockEnvironment.token = '';
    });

    it('usa el backendDomain y el token que entrega el portal', async () => {
      requestPortalSessionMock.mockResolvedValue({
        backendDomain: 'https://dev-iclatam.npe.intl.ca-nane1.gcp.efx',
        token: 'portal-token',
      });

      await expect(loadAppConfig()).resolves.toEqual({
        apiBaseUrl: 'https://dev-iclatam.npe.intl.ca-nane1.gcp.efx',
        token: 'portal-token',
        filesBaseUrl: '/mft-api',
        mftUploadProxies: mockEnvironment.mftUploadProxies,
        mftFolderOverride: '',
      });
    });

    it('inicia sin dominio ni token si el portal no entrega sesión', async () => {
      requestPortalSessionMock.mockResolvedValue(null);

      await expect(loadAppConfig()).resolves.toMatchObject({ apiBaseUrl: '', token: '' });
      expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('Sin sesión del portal'));
    });
  });
});
