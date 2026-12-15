import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, concat, defer, map, mergeMap, of, tap, throwError } from 'rxjs';

import { BatchProcess } from '@core/models/batch-process.model';
import { BatchProcessService } from '@core/services/batch-process.service';
import { MftService } from '@core/services/mft.service';
import { toCsvFile } from './csv-file.validator';

/** Etapas del envío de un nuevo proceso. */
export type SubmissionStage = 'session' | 'upload' | 'register';

/** Estado que se muestra en pantalla mientras se envía el proceso. */
export type SubmissionState =
  | { stage: 'session' }
  | { stage: 'upload'; percent: number }
  | { stage: 'register' }
  | { stage: 'done'; process: BatchProcess };

/** Error de envío indicando en qué etapa falló. */
export class SubmissionError extends Error {
  constructor(
    readonly stage: SubmissionStage,
    cause: unknown,
  ) {
    super(`Falló la etapa ${stage}`, { cause });
  }
}

/** Mensaje para el usuario según la etapa en que falló el envío. */
export function submissionErrorMessage(error: unknown): string {
  const stage = error instanceof SubmissionError ? error.stage : null;
  const status = error instanceof SubmissionError && error.cause instanceof HttpErrorResponse ? error.cause.status : null;

  switch (stage) {
    case 'session':
      return 'No fue posible obtener la autorización para subir el archivo a MFT.';
    case 'upload':
      return status === 0
        ? 'No fue posible conectar con MFT (Files.com) para subir el archivo.'
        : 'No fue posible subir el archivo a MFT. Intente nuevamente.';
    case 'register':
      return 'El archivo se subió a MFT, pero no fue posible registrar el proceso. Contacte al administrador.';
    default:
      return 'No fue posible crear el proceso. Intente nuevamente.';
  }
}

export interface SubmissionRequest {
  organization: string;
  orchestration: string;
  file: File;
  recordsQuantity: number;
}

/**
 * Crea un proceso batch:
 *  1. Obtiene la API key de Files.com (GET /api/mft/session).
 *  2. Sube el archivo a MFT (Files.com) y obtiene su nombre único en el bucket.
 *  3. Solo si la subida terminó bien, registra el proceso (POST /api/batch-processes) con ese nombre.
 */
@Injectable({ providedIn: 'root' })
export class ProcessSubmissionService {
  private readonly mft = inject(MftService);
  private readonly processes = inject(BatchProcessService);

  submit(request: SubmissionRequest): Observable<SubmissionState> {
    const { organization, orchestration, file, recordsQuantity } = request;
    // Un .txt se sube y se registra como .csv: la UI solo le ahorra al usuario cambiar la extensión.
    const uploadFile = toCsvFile(file);

    const apiKey$ = this.mft.getFilesApiKey().pipe(failAt('session'));

    // Nombre único del archivo en el bucket; lo informa la última emisión de la subida.
    let uniqueFileName: string | undefined;

    const upload$ = (apiKey: string) =>
      this.mft.uploadFile(uploadFile, this.mft.inboundFolder(orchestration), apiKey).pipe(
        tap((p) => (uniqueFileName = p.uniqueFileName ?? uniqueFileName)),
        failAt('upload'),
        map((p): SubmissionState => ({ stage: 'upload', percent: percentOf(p.loaded, p.total) })),
      );

    const register$ = defer(() => {
      if (!uniqueFileName) {
        return throwError(() => new Error('MFT no informó el nombre único del archivo.'));
      }
      return this.processes.createProcess(organization, orchestration, uploadFile.name, uniqueFileName, recordsQuantity);
    }).pipe(
      failAt('register'),
      map((process): SubmissionState => ({ stage: 'done', process })),
    );

    // concat: cada etapa empieza solo cuando la anterior terminó sin error.
    return concat(
      of<SubmissionState>({ stage: 'session' }),
      apiKey$.pipe(
        mergeMap((apiKey) =>
          concat(upload$(apiKey), of<SubmissionState>({ stage: 'register' }), register$),
        ),
      ),
    );
  }
}

function percentOf(loaded: number, total: number): number {
  return total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 100;
}

/** Envuelve cualquier error en SubmissionError con la etapa indicada. */
function failAt<T>(stage: SubmissionStage) {
  return catchError<T, Observable<never>>((cause: unknown) =>
    throwError(() => (cause instanceof SubmissionError ? cause : new SubmissionError(stage, cause))),
  );
}
