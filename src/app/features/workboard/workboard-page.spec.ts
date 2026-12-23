import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import {
  BatchProcess,
  ProcessStatus,
  canDownloadObservations,
  canDownloadOutput,
} from '@core/models/batch-process.model';
import { BatchProcessService } from '@core/services/batch-process.service';
import { ContextService } from '@core/services/context.service';
import { WORKBOARD_REFRESH_MS, WorkboardPage } from './workboard-page';

function process(
  id: number,
  status: ProcessStatus,
  createdAt: string,
  flags: { hasSuccess?: boolean; hasErrors?: boolean } = {},
): BatchProcess {
  return {
    id,
    fileName: `archivo-${id}.csv`,
    recordsQuantity: 10,
    createdAt,
    processEndDate: null,
    status,
    statusLabel: { '001': 'PENDIENTE', '004': 'FINALIZADO', '005': 'CANCELADO' }[status as string] ?? 'OTRO',
    hasSuccess: flags.hasSuccess ?? false,
    successFileName: flags.hasSuccess ? `archivo-${id}_salida.csv` : null,
    hasErrors: flags.hasErrors ?? false,
    errorFileName: flags.hasErrors ? `archivo-${id}_errores.txt` : null,
    userId: 'user-1',
    userName: 'Usuario Uno',
  };
}

const PROCESSES: BatchProcess[] = [
  process(1, ProcessStatus.Finished, '2026-11-01T10:00:00Z', { hasSuccess: true, hasErrors: true }),
  process(2, ProcessStatus.Cancelled, '2026-11-03T10:00:00Z', { hasErrors: true }),
  process(3, ProcessStatus.Pending, '2026-11-02T10:00:00Z'),
];

describe('Reglas de descarga', () => {
  it('Salida y Ver Obs. dependen de lo que informa el backend (hasSuccess / hasErrors)', () => {
    expect(canDownloadOutput(process(1, ProcessStatus.Cancelled, '', { hasSuccess: true }))).toBe(true);
    expect(canDownloadOutput(process(1, ProcessStatus.Cancelled, ''))).toBe(false);
    expect(canDownloadObservations(process(1, ProcessStatus.Cancelled, '', { hasErrors: true }))).toBe(true);
    expect(canDownloadObservations(process(1, ProcessStatus.Cancelled, ''))).toBe(false);
  });

  it('el estado no habilita las descargas: un FINALIZADO sin archivos informados no permite descargar', () => {
    expect(canDownloadOutput(process(1, ProcessStatus.Finished, ''))).toBe(false);
    expect(canDownloadObservations(process(1, ProcessStatus.Finished, ''))).toBe(false);
  });
});

/** Como jasmine.clock(): solo se simulan los timers; promesas, microtareas y Date siguen reales. */
function useTimerOnlyFakes(): void {
  jest.useFakeTimers({
    doNotFake: [
      'nextTick',
      'queueMicrotask',
      'Date',
      'performance',
      'hrtime',
      'setImmediate',
      'clearImmediate',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'requestIdleCallback',
      'cancelIdleCallback',
    ],
  });
}

describe('WorkboardPage', () => {
  let getProcesses: jest.Mock;
  let getProcessesResult: Observable<BatchProcess[]>;

  beforeEach(() => (getProcessesResult = of(PROCESSES)));

  async function render() {
    getProcesses = jest.fn().mockReturnValue(getProcessesResult);
    TestBed.configureTestingModule({
      imports: [WorkboardPage],
      providers: [provideRouter([]), { provide: BatchProcessService, useValue: { getProcesses } }],
    });
    TestBed.inject(ContextService).setContext({ name: 'ORG', orchestrations: [{ name: 'm' }] }, { name: 'm' });
    const fixture = TestBed.createComponent(WorkboardPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const dataRows = (el: HTMLElement) => Array.from(el.querySelectorAll('tr.mat-mdc-row:not(.mat-mdc-no-data-row)'));

  it('muestra el título Procesos Actuales', async () => {
    const el = await render();
    expect(el.querySelector('h1')?.textContent?.trim()).toBe('Procesos Actuales');
  });

  it('muestra los contadores por estado', async () => {
    const el = await render();
    const summary = Object.fromEntries(
      Array.from(el.querySelectorAll('.summary__item')).map((item) => [
        item.querySelector('.summary__label')?.textContent?.trim(),
        item.querySelector('.summary__value')?.textContent?.trim(),
      ]),
    );
    // Fixtures: un finalizado, un cancelado y un pendiente.
    expect(summary).toEqual({ Total: '3', 'En curso': '1', Finalizados: '1', Cancelados: '1' });
  });

  it('si la carga falla no muestra contadores en cero', async () => {
    getProcessesResult = throwError(() => new Error('boom'));
    const el = await render();
    expect(el.textContent).toContain('No fue posible cargar los procesos.');
    expect(el.querySelector('.summary')).toBeNull();
  });

  it('muestra la columna Inicio / Término / Duración', async () => {
    const el = await render();
    expect(el.querySelectorAll('app-process-timespan').length).toBe(3);
    const headers = Array.from(el.querySelectorAll('th')).map((th) => th.textContent ?? '');
    expect(headers.some((h) => h.includes('Inicio / Término /'))).toBe(true);
    expect(headers.some((h) => h.includes('Fecha del Procesamiento'))).toBe(false);
  });

  it('carga los procesos de la organización y orquestación activas', async () => {
    await render();
    expect(getProcesses).toHaveBeenCalledWith('ORG', 'm');
  });

  it('no tiene botón Actualizar: la lista se recarga sola cada WORKBOARD_REFRESH_MS', async () => {
    useTimerOnlyFakes();
    try {
      const el = await render();
      expect(Array.from(el.querySelectorAll('button')).some((b) => b.textContent?.includes('Actualizar'))).toBe(false);
      expect(getProcesses).toHaveBeenCalledTimes(1);

      jest.advanceTimersByTime(WORKBOARD_REFRESH_MS);
      TestBed.tick();
      expect(getProcesses).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });

  it('no recarga mientras la pestaña está oculta', async () => {
    useTimerOnlyFakes();
    const visibility = jest.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    try {
      await render();
      jest.advanceTimersByTime(WORKBOARD_REFRESH_MS * 2);
      TestBed.tick();
      expect(getProcesses).toHaveBeenCalledTimes(1);

      visibility.mockReturnValue('visible');
      document.dispatchEvent(new Event('visibilitychange'));
      TestBed.tick();
      expect(getProcesses).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });

  it('ordena más recientes primero con número correlativo descendente', async () => {
    const el = await render();
    const cells = dataRows(el).map((r) => [r.children[0].textContent?.trim(), r.children[1].textContent?.trim()]);
    expect(cells).toEqual([
      ['3', 'archivo-2.csv'],
      ['2', 'archivo-3.csv'],
      ['1', 'archivo-1.csv'],
    ]);
  });

  it('muestra el nombre del estado que envía el API', async () => {
    const el = await render();
    const labels = Array.from(el.querySelectorAll('app-status-badge .badge__label')).map((b) => b.textContent?.trim());
    expect(labels).toEqual(['CANCELADO', 'PENDIENTE', 'FINALIZADO']);
  });

  it('habilita Salida / Ver Obs. según hasSuccess / hasErrors', async () => {
    const el = await render();
    const disabled = dataRows(el).map((r) =>
      Array.from(r.querySelectorAll<HTMLButtonElement>('button')).map((b) => b.disabled),
    );
    // [Salida, Ver Obs.] por fila: cancelado con errores, pendiente, finalizado con salida y errores
    expect(disabled).toEqual([
      [true, false],
      [true, true],
      [false, false],
    ]);
  });
});
