import { BatchProcess, ProcessStatus } from '@core/models/batch-process.model';

/** Contadores del resumen de Procesos Actuales. */
export interface ProcessSummary {
  total: number;
  /** Pendiente + Validación + Ejecución. */
  inProgress: number;
  finished: number;
  cancelled: number;
}

const IN_PROGRESS: readonly string[] = [ProcessStatus.Pending, ProcessStatus.Validation, ProcessStatus.Execution];

/** Cuenta los procesos por estado. Un código desconocido cuenta solo en el total. */
export function summarizeProcesses(list: readonly BatchProcess[]): ProcessSummary {
  const count = (match: (status: string) => boolean) => list.filter((p) => match(p.status)).length;
  return {
    total: list.length,
    inProgress: count((s) => IN_PROGRESS.includes(s)),
    finished: count((s) => s === ProcessStatus.Finished),
    cancelled: count((s) => s === ProcessStatus.Cancelled),
  };
}
