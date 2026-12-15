import { HttpEventType, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { APP_CONFIG, AppConfig } from '@core/config/app-config';
import { MftUploadProgress } from '@core/models/mft.model';
import { MftService, joinMftPath, toUniqueFileName } from './mft.service';

const FILES = 'https://files.uat.latam.equifax.com/api/rest/v1';
const PATH = 'interconnect/produbanco-iv/inbound/clientes.csv';
const ENCODED = encodeURIComponent(PATH);

/** El servicio encadena los pasos con await: espera a que se dispare el siguiente request. */
const nextStep = () => new Promise((resolve) => setTimeout(resolve));

describe('joinMftPath', () => {
  it('une carpeta y archivo sin "/" inicial ni dobles', () => {
    expect(joinMftPath('/interconnect/x/inbound/', 'a.csv')).toBe('interconnect/x/inbound/a.csv');
    expect(joinMftPath('interconnect/x/inbound', 'a.csv')).toBe('interconnect/x/inbound/a.csv');
  });
});

describe('toUniqueFileName', () => {
  it('usa display_name sin .rle', () => {
    expect(toUniqueFileName({ path: 'x/inbound/a.csv', display_name: 'BATH_a2026.csv.rle' })).toBe('BATH_a2026.csv');
    expect(toUniqueFileName({ path: 'x/inbound/a.csv', display_name: 'BATH_a2026.csv' })).toBe('BATH_a2026.csv');
  });

  it('si no viene display_name, usa el último segmento de path', () => {
    expect(toUniqueFileName({ path: 'x/inbound/BATH_a.csv.RLE' })).toBe('BATH_a.csv');
  });
});

describe('MftService', () => {
  let service: MftService;
  let httpMock: HttpTestingController;

  function setup(config: Partial<AppConfig> = {}) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: APP_CONFIG,
          useValue: {
            apiBaseUrl: '',
            token: 't',
            filesBaseUrl: 'https://files.uat.latam.equifax.com',
            mftUploadProxies: [],
            mftFolderOverride: '',
            ...config,
          },
        },
      ],
    });
    service = TestBed.inject(MftService);
    httpMock = TestBed.inject(HttpTestingController);
  }

  afterEach(() => httpMock.verify());

  it('obtiene la API key en texto plano desde /api/mft/session', () => {
    setup();
    let key: string | undefined;
    service.getFilesApiKey().subscribe((k) => (key = k));
    const req = httpMock.expectOne('/ui-batch-latam-backend/api/mft/session');
    expect(req.request.responseType).toBe('text');
    req.flush('2703be8a1838\n');
    expect(key).toBe('2703be8a1838');
  });

  it('carpeta destino: la de prueba si está configurada, si no interconnect/{orquestación}/inbound', () => {
    setup({ mftFolderOverride: 'interconnect/produbanco-iv/inbound' });
    expect(service.inboundFolder('modelobolivariano')).toBe('interconnect/produbanco-iv/inbound');
    TestBed.resetTestingModule();
    setup();
    expect(service.inboundFolder('modelobolivariano')).toBe('interconnect/modelobolivariano/inbound');
  });

  it('reescribe la URL de subida (S3 o Files.com) al proxy del mismo dominio, conservando ruta y firma', () => {
    setup({
      mftUploadProxies: [
        { host: 'files.uat.latam.equifax.com', path: '/mft-api' },
        { host: 's3.amazonaws.com', path: '/mft-storage' },
      ],
    });
    expect(service.storageUrl('https://s3.amazonaws.com/objects.example/a%20b.csv?X-Amz-Signature=abc&X-Amz-Expires=900')).toBe(
      '/mft-storage/objects.example/a%20b.csv?X-Amz-Signature=abc&X-Amz-Expires=900',
    );
    expect(
      service.storageUrl('https://files.uat.latam.equifax.com/integrations/b-3/uploads?X-Files-Date=1&id=71d&part_number=1'),
    ).toBe('/mft-api/integrations/b-3/uploads?X-Files-Date=1&id=71d&part_number=1');
    expect(service.storageUrl('https://otro-host.example.com/x')).toBe('https://otro-host.example.com/x');
    expect(service.storageUrl('/mock-files-storage/r/1')).toBe('/mock-files-storage/r/1');
  });

  it('no envía headers que el navegador prohíbe (Host) pero sí los demás', async () => {
    setup();
    service.uploadFile(new File(['a'], 'clientes.csv'), 'interconnect/produbanco/inbound', 'KEY').subscribe();
    httpMock.expectOne(() => true).flush([
      {
        ref: 'r',
        part_number: 1,
        partsize: 100,
        upload_uri: '/s/1',
        http_method: 'PUT',
        headers: { Host: 'app-us-east-1.files.com', 'x-extra': 'ok' },
      },
    ]);
    await nextStep();
    const put = httpMock.expectOne('/s/1');
    expect(put.request.headers.has('Host')).toBeFalse();
    expect(put.request.headers.get('x-extra')).toBe('ok');
    put.flush('', { headers: { ETag: 'e' } });
    await nextStep();
    httpMock.expectOne(() => true).flush({ path: 'interconnect/produbanco/inbound/clientes.csv' });
    await nextStep();
  });

  it('sube en una parte: begin_upload → PUT a upload_uri (sin API key) → end', async () => {
    setup();
    const file = new File(['a;1\nb;2\n'], 'clientes.csv');
    const progress: MftUploadProgress[] = [];
    let completed = false;
    service
      .uploadFile(file, 'interconnect/produbanco-iv/inbound', 'KEY')
      .subscribe({ next: (p) => progress.push(p), complete: () => (completed = true) });

    // 1. begin_upload
    const begin = httpMock.expectOne(`${FILES}/file_actions/begin_upload/${ENCODED}`);
    expect(begin.request.method).toBe('POST');
    expect(begin.request.headers.get('X-FilesAPI-Key')).toBe('KEY');
    expect(begin.request.body).toEqual({ size: file.size, mkdir_parents: true });
    begin.flush([
      {
        ref: 'put-123',
        part_number: 1,
        partsize: 5_242_880,
        upload_uri: 'https://storage.example.com/upload?sig=abc',
        http_method: 'PUT',
        headers: { 'x-amz-acl': 'private' },
      },
    ]);
    await nextStep();

    // 2. PUT de los bytes
    const put = httpMock.expectOne('https://storage.example.com/upload?sig=abc');
    expect(put.request.method).toBe('PUT');
    expect(put.request.headers.has('X-FilesAPI-Key')).toBeFalse();
    expect(put.request.headers.get('x-amz-acl')).toBe('private');
    expect((put.request.body as Blob).size).toBe(file.size);
    put.event({ type: HttpEventType.UploadProgress, loaded: 4, total: file.size });
    put.flush('', { headers: { ETag: '"etag-1"' } });
    await nextStep();

    // 3. end
    const end = httpMock.expectOne(`${FILES}/files/${ENCODED}`);
    expect(end.request.method).toBe('POST');
    expect(end.request.headers.get('X-FilesAPI-Key')).toBe('KEY');
    expect(end.request.body).toEqual({
      action: 'end',
      ref: 'put-123',
      etags: [{ etag: '"etag-1"', part: 1 }],
      size: file.size,
    });
    end.flush({ path: PATH, display_name: 'BATHICLAT62161UAT_clientes20261208171659000.csv.rle', size: file.size });
    await nextStep();

    expect(progress[0]).toEqual({ loaded: 4, total: file.size });
    expect(progress.at(-1)).toEqual({
      loaded: file.size,
      total: file.size,
      path: PATH,
      uniqueFileName: 'BATHICLAT62161UAT_clientes20261208171659000.csv',
    });
    expect(completed).toBeTrue();
  });

  it('sube en varias partes cuando el archivo supera partsize', async () => {
    setup();
    const file = new File(['0123456789'], 'clientes.csv'); // 10 bytes, partes de 6
    let completed = false;
    service.uploadFile(file, 'interconnect/produbanco-iv/inbound', 'KEY').subscribe({ complete: () => (completed = true) });

    httpMock
      .expectOne(`${FILES}/file_actions/begin_upload/${ENCODED}`)
      .flush([{ ref: 'r', part_number: 1, partsize: 6, upload_uri: '/s/1', http_method: 'PUT' }]);
    await nextStep();
    const put1 = httpMock.expectOne('/s/1');
    expect((put1.request.body as Blob).size).toBe(6);
    put1.flush('', { headers: { ETag: 'e1' } });
    await nextStep();

    const begin2 = httpMock.expectOne(`${FILES}/file_actions/begin_upload/${ENCODED}`);
    expect(begin2.request.body).toEqual({ part: 2, parts: 1, ref: 'r' });
    begin2.flush([{ ref: 'r', part_number: 2, partsize: 6, upload_uri: '/s/2', http_method: 'PUT' }]);
    await nextStep();
    const put2 = httpMock.expectOne('/s/2');
    expect((put2.request.body as Blob).size).toBe(4);
    put2.flush('', { headers: { ETag: 'e2' } });
    await nextStep();

    const end = httpMock.expectOne(`${FILES}/files/${ENCODED}`);
    expect(end.request.body.etags).toEqual([
      { etag: 'e1', part: 1 },
      { etag: 'e2', part: 2 },
    ]);
    end.flush({ path: PATH });
    await nextStep();
    expect(completed).toBeTrue();
  });

  it('si falla el PUT, no finaliza y emite el error', async () => {
    setup();
    let error: unknown;
    service
      .uploadFile(new File(['a'], 'clientes.csv'), 'interconnect/produbanco-iv/inbound', 'KEY')
      .subscribe({ error: (e: unknown) => (error = e) });
    httpMock
      .expectOne(`${FILES}/file_actions/begin_upload/${ENCODED}`)
      .flush([{ ref: 'r', part_number: 1, partsize: 100, upload_uri: '/s/1', http_method: 'PUT' }]);
    await nextStep();
    httpMock.expectOne('/s/1').flush('denied', { status: 403, statusText: 'Forbidden' });
    await nextStep();
    expect(error).toBeTruthy();
    httpMock.expectNone(`${FILES}/files/${ENCODED}`);
  });
});
