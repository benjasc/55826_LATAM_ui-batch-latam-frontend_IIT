import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { BatchProcess, ProcessStatus } from '@core/models/batch-process.model';
import { BatchProcessService } from './batch-process.service';

describe('BatchProcessService', () => {
  let service: BatchProcessService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(BatchProcessService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('lista los procesos con GET /listall, headers de contexto, y los convierte al modelo', () => {
    let result: BatchProcess[] | undefined;
    service.getProcesses('ECICBANCOBOLIVARIANO', 'modelobolivariano').subscribe((p) => (result = p));

    const req = httpMock.expectOne('/ui-batch-latam-backend/api/listall');
    expect(req.request.method).toBe('GET');
    expect(req.request.headers.get('organization')).toBe('ECICBANCOBOLIVARIANO');
    expect(req.request.headers.get('orchestration')).toBe('modelobolivariano');
    req.flush([
      {
        id: 2,
        fileName: 'new_file.csv',
        fileProcess: null,
        recordsQuantity: 3333,
        createdAt: '2026-11-19T21:19:56.721Z',
        processDate: null,
        processEndDate: '2026-11-19T22:05:00Z',
        uniqueFileName: 'BATHICLAT62161UAT_new_file20261119181956000.csv',
        statusCode: '001',
        status: 'PENDIENTE',
        organization: 'ECICBANCOBOLIVARIANO',
        orchestration: 'modelobolivariano',
        hasErrors: null,
        errorFilename: null,
        hasSuccess: true,
        successFilename: 'new_file_out.csv',
      },
    ]);

    expect(result).toEqual([
      {
        id: 2,
        fileName: 'new_file.csv',
        recordsQuantity: 3333,
        createdAt: '2026-11-19T21:19:56.721Z',
        processEndDate: '2026-11-19T22:05:00Z',
        status: ProcessStatus.Pending,
        statusLabel: 'PENDIENTE',
        hasSuccess: true,
        successFileName: 'new_file_out.csv',
        hasErrors: false,
        errorFileName: null,
        userId: null,
        userName: null,
      },
    ]);
  });

  it('busca con POST /batch-processes/search: días locales dd/MM/yyyy, zona horaria y alcance', () => {
    const criteria = {
      organization: 'ORG',
      orchestration: 'orq',
      startDate: new Date(2026, 10, 1),
      endDate: new Date(2026, 10, 30),
    };
    service.searchProcesses({ ...criteria, scope: 'mine' }).subscribe();
    let req = httpMock.expectOne('/ui-batch-latam-backend/api/batch-processes/search');
    expect(req.request.method).toBe('POST');
    expect(req.request.headers.get('organization')).toBe('ORG');
    expect(req.request.headers.get('orchestration')).toBe('orq');
    expect(req.request.body).toEqual({
      startDate: '01/11/2026',
      endDate: '30/11/2026',
      allUsers: false,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
    req.flush([]);

    service.searchProcesses({ ...criteria, scope: 'all' }).subscribe();
    req = httpMock.expectOne('/ui-batch-latam-backend/api/batch-processes/search');
    expect(req.request.body.allUsers).toBe(true);
    expect(req.request.body.userId).toBeUndefined();
    req.flush([]);

    let result: BatchProcess[] | undefined;
    service.searchProcesses({ ...criteria, scope: 'user', userId: 'otro.usuario' }).subscribe((r) => (result = r));
    req = httpMock.expectOne('/ui-batch-latam-backend/api/batch-processes/search');
    expect(req.request.body.allUsers).toBe(false);
    expect(req.request.body.userId).toBe('otro.usuario');
    req.flush([
      {
        id: 7,
        fileName: 'a.csv',
        recordsQuantity: 3,
        createdAt: '2026-11-05T10:00:00Z',
        statusCode: '004',
        status: 'FINALIZADO',
        organization: 'ORG',
        orchestration: 'orq',
        userId: 'otro.usuario',
        userName: 'Otro Usuario',
      },
    ]);
    expect(result?.[0].userId).toBe('otro.usuario');
    expect(result?.[0].userName).toBe('Otro Usuario');
  });

  it('crea el proceso con POST /batch-processes { fileName, uniqueFileName, recordsQuantity } y headers de contexto', () => {
    let created: BatchProcess | undefined;
    service
      .createProcess('ECICBANCOBOLIVARIANO', 'modelobolivariano', 'new_file.csv', 'BATHICLAT1_new_file.csv', 3333)
      .subscribe((p) => (created = p));

    const req = httpMock.expectOne('/ui-batch-latam-backend/api/batch-processes');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      fileName: 'new_file.csv',
      uniqueFileName: 'BATHICLAT1_new_file.csv',
      recordsQuantity: 3333,
    });
    expect(req.request.headers.get('organization')).toBe('ECICBANCOBOLIVARIANO');
    expect(req.request.headers.get('orchestration')).toBe('modelobolivariano');
    req.flush({
      id: 2,
      fileName: 'new_file.csv',
      recordsQuantity: 3333,
      statusCode: '001',
      status: 'PENDIENTE',
      organization: 'ECICBANCOBOLIVARIANO',
      orchestration: 'modelobolivariano',
    });

    expect(created?.id).toBe(2);
    expect(created?.status).toBe(ProcessStatus.Pending);
    expect(created?.hasSuccess).toBe(false);
  });
});
