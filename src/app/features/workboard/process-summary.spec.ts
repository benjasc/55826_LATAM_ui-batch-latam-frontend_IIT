import { BatchProcess, ProcessStatus } from '@core/models/batch-process.model';
import { summarizeProcesses } from './process-summary';

const withStatus = (status: string) => ({ status }) as BatchProcess;

describe('summarizeProcesses', () => {
  it('agrupa Pendiente, Validación y Ejecución como "en curso"; un código desconocido cuenta solo en el total', () => {
    const list = ['001', '002', '003', '004', '004', '005', '999'].map(withStatus);
    expect(summarizeProcesses(list)).toEqual({ total: 7, inProgress: 3, finished: 2, cancelled: 1 });
  });

  it('lista vacía: todo en cero', () => {
    expect(summarizeProcesses([])).toEqual({ total: 0, inProgress: 0, finished: 0, cancelled: 0 });
  });

  it('usa los códigos del enum', () => {
    expect(summarizeProcesses([withStatus(ProcessStatus.Finished)]).finished).toBe(1);
  });
});
