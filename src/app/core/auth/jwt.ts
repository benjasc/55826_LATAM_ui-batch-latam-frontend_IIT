import { CurrentUser, Role } from '@core/models/user.model';

/** Prefijo de los roles en el token de Equifax (EFX_IC_ROLE_LATAM_UI_BATCH_ADMIN, ...). */
const ROLE_PREFIX = 'EFX_IC_ROLE_';
const KNOWN_ROLES = Object.values(Role) as string[];

/**
 * Lee el payload de un JWT SIN verificar la firma. Solo sirve para decidir qué muestra la UI:
 * quien protege los datos es el backend, que sí valida el token.
 * @returns los claims, o null si el texto no es un JWT.
 */
export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[1]) {
    return null;
  }
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const bytes = Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
    const payload: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * Usuario actual a partir de los claims del token:
 * `UserId`, `name` (o `given_name`) y `roles` sin el prefijo EFX_IC_ROLE_ (solo los roles de esta app).
 * @returns null si el token no es un JWT o no trae `UserId`.
 */
export function userFromToken(token: string): CurrentUser | null {
  const claims = decodeJwtPayload(token);
  const userId = typeof claims?.['UserId'] === 'string' ? claims['UserId'].trim() : '';
  if (!claims || !userId) {
    return null;
  }
  const name = [claims['name'], claims['given_name']].find((v): v is string => typeof v === 'string' && !!v.trim());
  const roles = (Array.isArray(claims['roles']) ? claims['roles'] : [])
    .filter((role): role is string => typeof role === 'string' && role.startsWith(ROLE_PREFIX))
    .map((role) => role.slice(ROLE_PREFIX.length))
    .filter((role): role is Role => KNOWN_ROLES.includes(role));
  return { userId, name: name?.trim() ?? userId, roles };
}
