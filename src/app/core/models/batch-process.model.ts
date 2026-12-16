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
  /** Fecha de creación del proceso (ISO 8601). Es el "Inicio" que ve el usuario. */
  createdAt: string;
  /** Fecha en que el proceso finalizó o se canceló (ISO 8601); null si aún no termina. Es el "Término". */
  processEndDate: string | null;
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
  /** Usuario que creó el proceso (claim UserId). */
  userId: string | null;
  /** Nombre del usuario que creó el proceso. */
  userName: string | null;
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
  statusUpdatedAt?: string | null;
  statusCode: string;
  status: string;
  organization: string;
  orchestration: string;
  hasErrors?: boolean | null;
  errorFilename?: string | null;
  hasSuccess?: boolean | null;
  successFilename?: string | null;
  userId?: string | null;
  userName?: string | null;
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
    processEndDate: dto.processEndDate ?? null,
    status: dto.statusCode as ProcessStatus,
    statusLabel: dto.status,
    hasSuccess: dto.hasSuccess === true,
    successFileName: dto.successFilename ?? null,
    hasErrors: dto.hasErrors === true,
    errorFileName: dto.errorFilename ?? null,
    userId: dto.userId ?? null,
    userName: dto.userName ?? null,
  };
}

/**
 * De quién son los procesos que se buscan:
 * - mine: los del usuario del token (cualquier rol);
 * - all: todos los usuarios (solo admin);
 * - user: un usuario específico (solo admin).
 */
export type SearchScope = 'mine' | 'all' | 'user';

/** Filtros de la pantalla Buscar Procesos. */
export interface ProcessSearchCriteria {
  /** Nombre de la organización activa. */
  organization: string;
  /** Nombre de la orquestación activa. */
  orchestration: string;
  startDate: Date;
  endDate: Date;
  scope: SearchScope;
  /** Solo con scope 'user'. */
  userId?: string | null;
}

/** Body de POST /api/batch-processes/search. */
export interface SearchBatchProcessesRequest {
  /** dd/MM/yyyy (día local del usuario). */
  startDate: string;
  endDate: string;
  allUsers: boolean;
  userId?: string;
  /** Zona horaria IANA del navegador, para que el backend use días locales y no UTC. */
  timeZone: string;
}

/** "Salida" se habilita solo cuando el backend informa que hay archivo de salida (hasSuccess). */
export function canDownloadOutput(process: BatchProcess): boolean {
  return process.hasSuccess;
}

/** "Ver Obs." se habilita solo cuando el backend informa que hay archivo de observaciones (hasErrors). */
export function canDownloadObservations(process: BatchProcess): boolean {
  return process.hasErrors;
}
