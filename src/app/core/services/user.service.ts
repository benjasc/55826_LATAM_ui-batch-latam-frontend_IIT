import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, map } from 'rxjs';

import { environment } from '@env/environment';
import { userFromToken } from '@core/auth/jwt';
import { API } from '@core/config/api-endpoints';
import { APP_CONFIG } from '@core/config/app-config';
import { contextHeaders } from '@core/http/context-headers';
import { BatchUserDto, CurrentUser, Role, User } from '@core/models/user.model';

/**
 * Usuario de prueba, solo cuando el token no es un JWT (modo mock con token "local").
 * Es admin si environment.mockAdmin.
 */
export const MOCK_CURRENT_USER: CurrentUser = {
  userId: 'usuario.demo',
  name: 'Usuario Demo',
  roles: environment.mockAdmin ? [Role.User, Role.Admin] : [Role.User],
};

@Injectable({ providedIn: 'root' })
export class UserService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(APP_CONFIG);

  /** Usuario que inició sesión, leído del token (UserId, name, roles). */
  private readonly _currentUser = signal<CurrentUser>(userFromToken(this.config.token) ?? MOCK_CURRENT_USER);

  readonly currentUser = this._currentUser.asReadonly();
  /** Solo decide qué muestra la UI; el backend valida el rol en cada llamada. */
  readonly isAdmin = computed(() => this._currentUser().roles.includes(Role.Admin));

  /** Usuarios con procesos en la organización y orquestación (solo admin). GET /api/batch-processes/users */
  getOrganizationUsers(organization: string, orchestration: string): Observable<User[]> {
    return this.http
      .get<BatchUserDto[]>(API.batchUsers, { headers: contextHeaders(organization, orchestration) })
      .pipe(map((users) => (users ?? []).map((u) => ({ userId: u.userId, name: u.name?.trim() || u.userId }))));
  }
}
