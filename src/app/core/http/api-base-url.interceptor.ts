import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';

import { API_PREFIX } from '@core/config/api-endpoints';
import { APP_CONFIG } from '@core/config/app-config';

/**
 * Antepone el dominio del backend (APP_CONFIG.apiBaseUrl) solo a las rutas de nuestro backend
 * (/ui-batch-latam-backend/...). Otras rutas relativas (/mft-api, /mft-storage) son del propio
 * servidor de la UI y no se tocan.
 */
export const apiBaseUrlInterceptor: HttpInterceptorFn = (req, next) => {
  const { apiBaseUrl } = inject(APP_CONFIG);
  if (!apiBaseUrl || !req.url.startsWith(API_PREFIX)) {
    return next(req);
  }
  return next(req.clone({ url: `${apiBaseUrl.replace(/\/+$/, '')}${req.url}` }));
};
