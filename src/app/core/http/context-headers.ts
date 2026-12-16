import { HttpHeaders } from '@angular/common/http';

/** Headers con la organización y orquestación activas, requeridos por los endpoints de procesos. */
export function contextHeaders(organization: string, orchestration: string): HttpHeaders {
  return new HttpHeaders({ organization, orchestration });
}
