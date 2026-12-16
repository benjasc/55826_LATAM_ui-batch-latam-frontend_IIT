import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, delay, map, of } from 'rxjs';

import { API } from '@core/config/api-endpoints';
import { contextHeaders } from '@core/http/context-headers';
import {
  BatchProcess,
  BatchProcessDto,
  CreateBatchProcessRequest,
  ProcessSearchCriteria,
  SearchBatchProcessesRequest,
  toBatchProcess,
} from '@core/models/batch-process.model';

/** Date -> "dd/MM/yyyy" con la fecha LOCAL (la que el usuario eligió en el calendario). */
export function toApiDay(date: Date): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${date.getFullYear()}`;
}

/** Zona horaria IANA del navegador (por ejemplo America/Santiago). */
export function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

@Injectable({ providedIn: 'root' })
export class BatchProcessService {
  private readonly http = inject(HttpClient);

  /** Procesos del usuario del token para la organización/orquestación activa (Procesos Actuales). */
  getProcesses(organization: string, orchestration: string): Observable<BatchProcess[]> {
    return this.http
      .get<BatchProcessDto[]>(API.listAll, { headers: contextHeaders(organization, orchestration) })
      .pipe(map((processes) => (processes ?? []).map(toBatchProcess)));
  }

  /**
   * Registra un nuevo proceso batch (estado PENDIENTE) después de subir el archivo a MFT.
   * `uniqueFileName` es el nombre con que quedó el archivo en el bucket.
   */
  createProcess(
    organization: string,
    orchestration: string,
    fileName: string,
    uniqueFileName: string,
    recordsQuantity: number,
  ): Observable<BatchProcess> {
    const body: CreateBatchProcessRequest = { fileName, uniqueFileName, recordsQuantity };
    return this.http
      .post<BatchProcessDto>(API.batchProcesses, body, { headers: contextHeaders(organization, orchestration) })
      .pipe(map(toBatchProcess));
  }

  /**
   * Busca procesos por rango de fechas (días locales completos, ambos inclusive).
   * POST /api/batch-processes/search. El backend exige rol admin para ver procesos de otros usuarios.
   */
  searchProcesses(criteria: ProcessSearchCriteria): Observable<BatchProcess[]> {
    const body: SearchBatchProcessesRequest = {
      startDate: toApiDay(criteria.startDate),
      endDate: toApiDay(criteria.endDate),
      allUsers: criteria.scope === 'all',
      timeZone: browserTimeZone(),
    };
    if (criteria.scope === 'user' && criteria.userId) {
      body.userId = criteria.userId;
    }
    return this.http
      .post<BatchProcessDto[]>(API.searchProcesses, body, {
        headers: contextHeaders(criteria.organization, criteria.orchestration),
      })
      .pipe(map((processes) => (processes ?? []).map(toBatchProcess)));
  }

  /** Archivo CSV procesado (salida). TODO: descargar desde el backend/MFT cuando exista el endpoint. */
  downloadOutput(process: BatchProcess): Observable<Blob> {
    void process;
    const csv = 'rut;nombre;score\n11111111-1;Cliente Ejemplo;750\n';
    return of(new Blob([csv], { type: 'text/csv;charset=utf-8' })).pipe(delay(200));
  }

  /** Archivo TXT con los registros con error. TODO: descargar desde el backend/MFT cuando exista el endpoint. */
  downloadObservations(process: BatchProcess): Observable<Blob> {
    void process;
    const txt = 'Línea 2: documento inválido\n';
    return of(new Blob([txt], { type: 'text/plain;charset=utf-8' })).pipe(delay(200));
  }
}

