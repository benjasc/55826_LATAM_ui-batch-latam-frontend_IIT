import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { APP_CONFIG } from '@core/config/app-config';
import { User } from '@core/models/user.model';
import { MOCK_CURRENT_USER, UserService } from './user.service';

function fakeJwt(payload: object): string {
  const base64url = btoa(JSON.stringify(payload)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `h.${base64url}.s`;
}

describe('UserService', () => {
  function setup(token: string) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: APP_CONFIG,
          useValue: { apiBaseUrl: '', token, filesBaseUrl: '', mftUploadProxies: [], mftFolderOverride: '' },
        },
      ],
    });
    return TestBed.inject(UserService);
  }

  it('toma el usuario y los roles del token: admin si tiene LATAM_UI_BATCH_ADMIN', () => {
    const admin = setup(
      fakeJwt({ UserId: 'u1', name: 'Uno', roles: ['EFX_IC_ROLE_LATAM_UI_BATCH_ADMIN', 'EFX_IC_ROLE_LATAM_UI_BATCH_USER'] }),
    );
    expect(admin.currentUser().userId).toBe('u1');
    expect(admin.isAdmin()).toBeTrue();

    TestBed.resetTestingModule();
    const user = setup(fakeJwt({ UserId: 'u2', roles: ['EFX_IC_ROLE_LATAM_UI_BATCH_USER'] }));
    expect(user.isAdmin()).toBeFalse();
  });

  it('si el token no es un JWT (modo mock) usa el usuario de prueba', () => {
    expect(setup('local').currentUser()).toEqual(MOCK_CURRENT_USER);
  });

  it('obtiene los usuarios de la orquestación con GET /batch-processes/users y headers de contexto', () => {
    const service = setup('local');
    let users: User[] | undefined;
    service.getOrganizationUsers('ORG', 'orq').subscribe((u) => (users = u));

    const req = TestBed.inject(HttpTestingController).expectOne('/ui-batch-latam-backend/api/batch-processes/users');
    expect(req.request.method).toBe('GET');
    expect(req.request.headers.get('organization')).toBe('ORG');
    expect(req.request.headers.get('orchestration')).toBe('orq');
    req.flush([
      { userId: 'a', name: 'Ana' },
      { userId: 'b', name: null },
    ]);
    expect(users).toEqual([
      { userId: 'a', name: 'Ana' },
      { userId: 'b', name: 'b' },
    ]);
  });
});
