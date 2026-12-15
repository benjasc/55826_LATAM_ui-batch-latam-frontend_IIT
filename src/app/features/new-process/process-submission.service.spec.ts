import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { BatchProcessService } from '@core/services/batch-process.service';
import { MftService } from '@core/services/mft.service';
import {
  ProcessSubmissionService,
  SubmissionError,
  SubmissionState,
  submissionErrorMessage,
} from './process-submission.service';

describe('ProcessSubmissionService', () => {
  let mft: jasmine.SpyObj<MftService>;
  let createProcess: jasmine.Spy;
  const file = new File(['a;1\nb;2'], 'clientes.csv');
  const request = { organization: 'ORG', orchestration: 'orq', file, recordsQuantity: 2 };

  beforeEach(() => {
    mft = jasmine.createSpyObj<MftService>('MftService', ['getFilesApiKey', 'uploadFile', 'inboundFolder']);
    mft.getFilesApiKey.and.returnValue(of('KEY'));
    mft.inboundFolder.and.returnValue('interconnect/orq/inbound');
    mft.uploadFile.and.returnValue(
      of(
        { loaded: 3, total: 7 },
        { loaded: 7, total: 7, path: 'interconnect/orq/inbound/clientes.csv', uniqueFileName: 'BATH_clientes.csv' },
      ),
    );
    createProcess = jasmine.createSpy('createProcess').and.returnValue(of({ id: 9 }));
    TestBed.configureTestingModule({
      providers: [
        { provide: MftService, useValue: mft },
        { provide: BatchProcessService, useValue: { createProcess } },
      ],
    });
  });

  function run() {
    const states: SubmissionState[] = [];
    let error: unknown;
    let completed = false;
    TestBed.inject(ProcessSubmissionService)
      .submit(request)
      .subscribe({ next: (s) => states.push(s), error: (e: unknown) => (error = e), complete: () => (completed = true) });
    return { states, error: () => error, completed: () => completed };
  }

  it('obtiene la key, sube el archivo y solo después registra el proceso con su nombre único', () => {
    const { states, completed } = run();
    expect(mft.uploadFile).toHaveBeenCalledWith(file, 'interconnect/orq/inbound', 'KEY');
    expect(createProcess).toHaveBeenCalledWith('ORG', 'orq', 'clientes.csv', 'BATH_clientes.csv', 2);
    expect(states.map((s) => (s.stage === 'upload' ? `upload ${s.percent}` : s.stage))).toEqual([
      'session',
      'upload 43',
      'upload 100',
      'register',
      'done',
    ]);
    expect(completed()).toBeTrue();
  });

  it('si no se obtiene la key, no sube ni registra', () => {
    mft.getFilesApiKey.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    const { error } = run();
    expect((error() as SubmissionError).stage).toBe('session');
    expect(mft.uploadFile).not.toHaveBeenCalled();
    expect(createProcess).not.toHaveBeenCalled();
  });

  it('si falla la subida a MFT, NO registra el proceso', () => {
    mft.uploadFile.and.returnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    const { error } = run();
    expect((error() as SubmissionError).stage).toBe('upload');
    expect(createProcess).not.toHaveBeenCalled();
    expect(submissionErrorMessage(error())).toContain('No fue posible conectar con MFT');
  });

  it('un .txt se sube a MFT y se registra como .csv', () => {
    const txt = new File(['a;1\nb;2'], 'clientes.txt');
    TestBed.inject(ProcessSubmissionService).submit({ ...request, file: txt }).subscribe();
    const uploaded = mft.uploadFile.calls.mostRecent().args[0];
    expect(uploaded.name).toBe('clientes.csv');
    expect(createProcess).toHaveBeenCalledWith('ORG', 'orq', 'clientes.csv', 'BATH_clientes.csv', 2);
  });

  it('si MFT no informa el nombre único, NO registra el proceso', () => {
    mft.uploadFile.and.returnValue(of({ loaded: 7, total: 7, path: 'interconnect/orq/inbound/clientes.csv' }));
    const { error } = run();
    expect((error() as SubmissionError).stage).toBe('register');
    expect(createProcess).not.toHaveBeenCalled();
  });

  it('si falla el registro, informa que el archivo ya quedó en MFT', () => {
    createProcess.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    const { error } = run();
    expect((error() as SubmissionError).stage).toBe('register');
    expect(submissionErrorMessage(error())).toContain('El archivo se subió a MFT');
  });
});
