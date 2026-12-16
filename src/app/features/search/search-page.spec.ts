import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { provideSpanishDates } from '@core/i18n/spanish-date-adapter';
import { BatchProcess, ProcessStatus } from '@core/models/batch-process.model';
import { BatchProcessService } from '@core/services/batch-process.service';
import { ContextService } from '@core/services/context.service';
import { UserService } from '@core/services/user.service';
import { SearchPage } from './search-page';

function process(id: number, fileName: string, createdAt: string, userId: string): BatchProcess {
  return {
    id,
    fileName,
    recordsQuantity: 5,
    createdAt,
    processEndDate: null,
    status: ProcessStatus.Finished,
    statusLabel: 'FINALIZADO',
    hasSuccess: true,
    successFileName: null,
    hasErrors: false,
    errorFileName: null,
    userId,
    userName: userId === 'otro.usuario' ? 'Otro Usuario' : 'Usuario Uno',
  };
}

const RESULTS: BatchProcess[] = [
  process(1, 'reciente.csv', '2026-11-05T10:00:00Z', 'user-1'),
  process(2, 'antiguo.csv', '2026-11-01T10:00:00Z', 'otro.usuario'),
];

const USERS = [
  { userId: 'user-1', name: 'Usuario Uno' },
  { userId: 'otro.usuario', name: 'Otro Usuario' },
];

describe('SearchPage', () => {
  let searchProcesses: jasmine.Spy;
  let getOrganizationUsers: jasmine.Spy;

  async function render(isAdmin: boolean) {
    searchProcesses = jasmine.createSpy('searchProcesses').and.returnValue(of(RESULTS));
    getOrganizationUsers = jasmine.createSpy('getOrganizationUsers').and.returnValue(of(USERS));
    TestBed.configureTestingModule({
      imports: [SearchPage],
      providers: [
        provideSpanishDates(),
        { provide: BatchProcessService, useValue: { searchProcesses } },
        {
          provide: UserService,
          useValue: {
            isAdmin: signal(isAdmin),
            currentUser: signal({ userId: 'user-1', name: 'Usuario Uno', roles: [] }),
            getOrganizationUsers,
          },
        },
      ],
    });
    TestBed.inject(ContextService).setContext({ name: 'ORG', orchestrations: [{ name: 'm' }] }, { name: 'm' });

    const fixture = TestBed.createComponent(SearchPage);
    const settle = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await settle();
    const el = fixture.nativeElement as HTMLElement;
    const cmp = fixture.componentInstance as any;
    const dataRows = () => Array.from(el.querySelectorAll('tr.mat-mdc-row:not(.mat-mdc-no-data-row)'));
    const headers = () => Array.from(el.querySelectorAll('th')).map((th) => th.textContent?.trim());
    return { el, cmp, settle, dataRows, headers };
  }

  const NOV = { startDate: new Date(2026, 10, 1), endDate: new Date(2026, 10, 6) };

  it('un usuario normal no ve la opción "Ver" y siempre busca sus procesos', async () => {
    const { el, cmp, settle } = await render(false);
    expect(el.textContent).not.toContain('Ver');
    expect(getOrganizationUsers).not.toHaveBeenCalled();

    cmp.form.patchValue({ ...NOV, scope: 'all' }); // aunque se forzara el valor, no aplica
    cmp.search();
    await settle();
    expect(searchProcesses).toHaveBeenCalledWith({
      ...NOV,
      scope: 'mine',
      userId: null,
      organization: 'ORG',
      orchestration: 'm',
    });
  });

  it('el admin ve "Ver" y por defecto busca sus procesos, sin columna Usuario', async () => {
    const { el, cmp, settle, headers } = await render(true);
    expect(el.textContent).toContain('Ver');
    cmp.form.patchValue(NOV);
    cmp.search();
    await settle();
    expect(searchProcesses.calls.mostRecent().args[0].scope).toBe('mine');
    expect(headers()).not.toContain('Usuario');
  });

  it('el admin puede buscar todos los usuarios y ve la columna Usuario', async () => {
    const { cmp, settle, headers, dataRows } = await render(true);
    cmp.form.patchValue({ ...NOV, scope: 'all' });
    cmp.search();
    await settle();
    expect(searchProcesses.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ scope: 'all', userId: null }));
    expect(headers()).toContain('Usuario');
    expect(dataRows()[0].textContent).toContain('Otro Usuario');
  });

  it('el admin puede buscar por usuario: carga los usuarios de la orquestación y exige elegir uno', async () => {
    const { el, cmp, settle } = await render(true);
    expect(getOrganizationUsers).toHaveBeenCalledWith('ORG', 'm');

    cmp.form.patchValue({ ...NOV, scope: 'user' });
    await settle();
    expect(el.textContent).toContain('Usuario');
    expect(cmp.form.hasError('userRequired')).toBeTrue();
    cmp.search();
    expect(searchProcesses).not.toHaveBeenCalled();

    cmp.form.patchValue({ userId: 'otro.usuario' });
    cmp.search();
    await settle();
    expect(searchProcesses.calls.mostRecent().args[0]).toEqual(
      jasmine.objectContaining({ scope: 'user', userId: 'otro.usuario' }),
    );
  });

  it('antes de buscar muestra la indicación y Buscar está deshabilitado', async () => {
    const { el } = await render(false);
    expect(el.textContent).toContain('Seleccione un rango de fechas y presione Buscar.');
    const buscar = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes('Buscar'))!;
    expect(buscar.disabled).toBeTrue();
  });

  it('numera los resultados en orden cronológico', async () => {
    const { cmp, settle, dataRows } = await render(false);
    cmp.form.patchValue(NOV);
    cmp.search();
    await settle();
    expect(dataRows().map((r) => [r.children[0].textContent?.trim(), r.children[1].textContent?.trim()])).toEqual([
      ['1', 'antiguo.csv'],
      ['2', 'reciente.csv'],
    ]);
  });

  it('muestra Inicio / Término / Duración en los resultados', async () => {
    const { el, cmp, settle, headers } = await render(false);
    cmp.form.patchValue(NOV);
    cmp.search();
    await settle();
    expect(el.querySelectorAll('app-process-timespan').length).toBe(2);
    expect(headers().some((h) => h?.includes('Inicio / Término /'))).toBeTrue();
    expect(headers().some((h) => h?.includes('Fecha del Procesamiento'))).toBeFalse();
  });

  it('muestra el título con el contexto activo', async () => {
    const { el } = await render(false);
    expect(el.querySelector('app-page-heading h1')?.textContent?.trim()).toBe('Buscar Procesos');
  });

  it('no permite buscar con un rango mayor a 30 días', async () => {
    const { cmp } = await render(false);
    cmp.form.patchValue({ startDate: new Date(2026, 0, 1), endDate: new Date(2026, 1, 15) });
    expect(cmp.form.hasError('rangeTooLong')).toBeTrue();
    cmp.search();
    expect(searchProcesses).not.toHaveBeenCalled();
  });

  it('Limpiar borra las fechas, vuelve a "Mis procesos" y quita los resultados', async () => {
    const { el, cmp, settle, dataRows } = await render(true);
    cmp.form.patchValue({ ...NOV, scope: 'all' });
    cmp.search();
    await settle();
    expect(dataRows().length).toBe(2);

    cmp.clear();
    await settle();
    expect(cmp.form.controls.startDate.value).toBeNull();
    expect(cmp.form.controls.scope.value).toBe('mine');
    expect(dataRows().length).toBe(0);
    expect(el.textContent).toContain('Seleccione un rango de fechas y presione Buscar.');
  });
});
