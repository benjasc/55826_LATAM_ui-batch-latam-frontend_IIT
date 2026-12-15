/** Códigos de estado de la tabla batch_status (campo statusCode del API). */
export enum ProcessStatus {
  Pending = '001',
  Validation = '002',
  Execution = '003',
  Finished = '004',
  Cancelled = '005',
}

/** Color de la etiqueta de estado. El texto NO se define aquí: viene del API (campo status). */
export type StatusTone = 'pending' | 'validation' | 'execution' | 'finished' | 'cancelled' | 'unknown';

export const STATUS_TONE: Record<ProcessStatus, StatusTone> = {
  [ProcessStatus.Pending]: 'pending',
  [ProcessStatus.Validation]: 'validation',
  [ProcessStatus.Execution]: 'execution',
  [ProcessStatus.Finished]: 'finished',
  [ProcessStatus.Cancelled]: 'cancelled',
};

/** Color según el código de estado; 'unknown' si el backend envía un código no contemplado. */
export function statusTone(status: string): StatusTone {
  return STATUS_TONE[status as ProcessStatus] ?? 'unknown';
}

/** Proceso batch del usuario (modelo del front). Tabla: batch_process */
export interface BatchProcess {
  id: number;
  fileName: string;
  /** Cantidad de registros del archivo de entrada (null si el backend no la informa). */
  recordsQuantity: number | null;
  /** Fecha de creación del proceso (ISO 8601). Es la "Fecha del Procesamiento" que ve el usuario. */
  createdAt: string;
  /** Código de estado (statusCode): define el color de la etiqueta. */
  status: ProcessStatus;
  /** Nombre del estado tal como lo envía el API (status), por ejemplo "PENDIENTE". */
  statusLabel: string;
  /** Hay archivo de salida (CSV procesado) para descargar. */
  hasSuccess: boolean;
  successFileName: string | null;
  /** Hay archivo de observaciones (registros con error) para descargar. */
  hasErrors: boolean;
  errorFileName: string | null;
}

/**
 * Proceso batch tal como lo devuelve el backend:
 * GET /api/listall (lista) y POST /api/batch-processes (proceso creado, con menos campos).
 */
export interface BatchProcessDto {
  id: number;
  fileName: string;
  fileProcess?: string | null;
  recordsQuantity: number | null;
  createdAt?: string | null;
  processDate?: string | null;
  processEndDate?: string | null;
  /** Nombre único del archivo en el bucket; el backend lo usa para asociar los eventos de Pub/Sub. */
  uniqueFileName?: string | null;
  statusCode: string;
  status: string;
  organization: string;
  orchestration: string;
  hasErrors?: boolean | null;
  errorFilename?: string | null;
  hasSuccess?: boolean | null;
  successFilename?: string | null;
}

/** Body de POST /api/batch-processes. */
export interface CreateBatchProcessRequest {
  /** Nombre original del archivo que eligió el usuario. */
  fileName: string;
  /** Nombre único con que se subió el archivo al bucket (sin `.rle`). */
  uniqueFileName: string;
  /** Cantidad de registros (entero >= 0). */
  recordsQuantity: number;
}

/** Convierte la respuesta del backend al modelo del front. */
export function toBatchProcess(dto: BatchProcessDto): BatchProcess {
  return {
    id: dto.id,
    fileName: dto.fileName,
    recordsQuantity: dto.recordsQuantity ?? null,
    createdAt: dto.createdAt ?? new Date().toISOString(),
    status: dto.statusCode as ProcessStatus,
    statusLabel: dto.status,
    hasSuccess: dto.hasSuccess === true,
    successFileName: dto.successFilename ?? null,
    hasErrors: dto.hasErrors === true,
    errorFileName: dto.errorFilename ?? null,
  };
}

/** Filtros de la pantalla Buscar Procesos. */
export interface ProcessSearchCriteria {
  /** Nombre de la organización activa. */
  organization: string;
  /** Nombre de la orquestación activa. */
  orchestration: string;
  userId: number;
  startDate: Date;
  endDate: Date;
}

/**
 * "Salida" se habilita cuando el backend informa que hay archivo de salida.
 * TODO (temporal): también con el proceso FINALIZADO, mientras la descarga sea simulada.
 */
export function canDownloadOutput(process: BatchProcess): boolean {
  return process.hasSuccess || process.status === ProcessStatus.Finished;
}

/**
 * "Ver Obs." se habilita cuando el backend informa que hay archivo de observaciones.
 * TODO (temporal): también con el proceso FINALIZADO, mientras la descarga sea simulada.
 */
export function canDownloadObservations(process: BatchProcess): boolean {
  return process.hasErrors || process.status === ProcessStatus.Finished;
}
