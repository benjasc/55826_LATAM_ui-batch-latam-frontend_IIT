import { Role } from '@core/models/user.model';
import { decodeJwtPayload, userFromToken } from './jwt';

/** JWT de prueba (sin firma válida: la UI no verifica la firma). */
function fakeJwt(payload: object): string {
  const json = new TextEncoder().encode(JSON.stringify(payload));
  const base64url = btoa(String.fromCharCode(...json)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `eyJhbGciOiJSUzI1NiJ9.${base64url}.firma`;
}

describe('JWT', () => {
  it('lee los claims del payload (base64url, con tildes)', () => {
    expect(decodeJwtPayload(fakeJwt({ name: 'Andrés Núñez' }))?.['name']).toBe('Andrés Núñez');
  });

  it('devuelve null si el texto no es un JWT', () => {
    expect(decodeJwtPayload('local')).toBeNull();
    expect(decodeJwtPayload('a.%%%.c')).toBeNull();
  });

  it('arma el usuario actual: UserId, name y solo los roles de la app sin el prefijo', () => {
    const user = userFromToken(
      fakeJwt({
        UserId: 'int_batchpec_uat',
        name: 'int_batchEcuador',
        roles: [
          'EFX_IC_ROLE_CS_VIEWER',
          'EFX_IC_ROLE_LATAM_UI_BATCH_ADMIN',
          'EFX_IC_ROLE_LATAM_UI_IC_USER',
          'EFX_IC_ROLE_LATAM_UI_BATCH_USER',
        ],
      }),
    );
    expect(user).toEqual({ userId: 'int_batchpec_uat', name: 'int_batchEcuador', roles: [Role.Admin, Role.User] });
  });

  it('usa given_name si no hay name, y userId si no hay ninguno', () => {
    expect(userFromToken(fakeJwt({ UserId: 'u1', given_name: 'Ana' }))?.name).toBe('Ana');
    expect(userFromToken(fakeJwt({ UserId: 'u1' }))?.name).toBe('u1');
  });

  it('sin UserId no hay usuario', () => {
    expect(userFromToken(fakeJwt({ name: 'x', roles: [] }))).toBeNull();
    expect(userFromToken('local')).toBeNull();
  });
});
