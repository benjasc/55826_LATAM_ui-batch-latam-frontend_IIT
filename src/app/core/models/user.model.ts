/** Roles de la aplicación (en el token llegan con el prefijo EFX_IC_ROLE_). */
export enum Role {
  User = 'LATAM_UI_BATCH_USER',
  Admin = 'LATAM_UI_BATCH_ADMIN',
}

/** Usuario de la aplicación. Tabla: batch_user */
export interface User {
  /** Identificador del usuario (claim UserId del token). */
  userId: string;
  name: string;
}

export interface CurrentUser extends User {
  roles: Role[];
}

/** Respuesta de GET /api/batch-processes/users (un elemento). */
export interface BatchUserDto {
  userId: string;
  name: string | null;
}
