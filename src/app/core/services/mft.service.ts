import { HttpClient, HttpEventType, HttpHeaders, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, Subscription, filter, last, map, tap } from 'rxjs';

import { API } from '@core/config/api-endpoints';
import { APP_CONFIG } from '@core/config/app-config';
import { FilesFileEntity, FilesUploadPart, MftUploadProgress } from '@core/models/mft.model';

const FILES_API = '/api/rest/v1';

/** Headers que el navegador no permite enviar (los maneja él mismo). Igual que el SDK oficial, se omiten. */
const FORBIDDEN_UPLOAD_HEADERS = ['host', 'content-length', 'connection', 'transfer-encoding'];

/** "/interconnect/x/inbound/" + "a.csv" -> "interconnect/x/inbound/a.csv" (sin "/" inicial ni dobles). */
export function joinMftPath(folder: string, fileName: string): string {
  return [...folder.split('/'), fileName].filter((segment) => segment.length > 0).join('/');
}

/**
 * Nombre único del archivo en el bucket a partir de la respuesta final de Files.com:
 * `display_name` (o, si no viene, el último segmento de `path`) sin la extensión `.rle`.
 */
export function toUniqueFileName(file: FilesFileEntity): string {
  const name = file.display_name?.trim() || file.path.split('/').filter((s) => s.length > 0).at(-1) || '';
  return name.replace(/\.rle$/i, '');
}

/**
 * Subida de archivos a MFT (Files.com) desde el navegador.
 *
 * Flujo oficial de Files.com (OpenAPI + SDK oficial de JavaScript):
 *  1. POST {files}/api/rest/v1/file_actions/begin_upload/{path}  (X-FilesAPI-Key) -> parte 1 (upload_uri, partsize, ref)
 *  2. PUT upload_uri con los bytes de la parte (URL prefirmada, SIN API key) -> ETag.
 *     Si el archivo es más grande que partsize, se pide la siguiente parte con begin_upload { part, ref }.
 *  3. POST {files}/api/rest/v1/files/{path} { action: 'end', ref, etags, size } -> archivo final
 *     (su `display_name` es el nombre único que se registra en el backend).
 * Si ya existe un archivo con el mismo nombre en la carpeta, Files.com lo sobrescribe (decisión del equipo).
 */
@Injectable({ providedIn: 'root' })
export class MftService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(APP_CONFIG);

  /** API key de Files.com que entrega el backend (respuesta en texto plano). */
  getFilesApiKey(): Observable<string> {
    return this.http.get(API.mftSession, { responseType: 'text' }).pipe(map((key) => key.trim()));
  }

  /** Carpeta destino en Files.com para la orquestación. */
  inboundFolder(orchestration: string): string {
    return this.config.mftFolderOverride || `interconnect/${orchestration}/inbound`;
  }

  /** Sube el archivo a la carpeta indicada, emitiendo el avance. La última emisión trae `path` y `uniqueFileName`. */
  uploadFile(file: File, folder: string, apiKey: string): Observable<MftUploadProgress> {
    return new Observable<MftUploadProgress>((subscriber) => {
      let current: Subscription | undefined;
      let cancelled = false;

      /** Ejecuta un request HTTP como promesa, permitiendo cancelarlo si se desuscriben. */
      const run = <T>(request$: Observable<T>): Promise<T> =>
        new Promise<T>((resolve, reject) => {
          if (cancelled) {
            reject(new Error('Subida cancelada'));
            return;
          }
          let value: T;
          current = request$.subscribe({
            next: (v) => (value = v),
            error: reject,
            complete: () => resolve(value),
          });
        });

      const upload = async (): Promise<void> => {
        const path = joinMftPath(folder, file.name);
        const total = file.size;
        const etags: { etag: string; part: number }[] = [];

        let grant = await run(this.beginUpload(path, apiKey, { size: total, mkdir_parents: true }));
        const ref = grant.ref;
        let offset = 0;

        for (;;) {
          const length = grant.partsize > 0 ? Math.min(grant.partsize, total - offset) : total - offset;
          const chunk = file.slice(offset, offset + length);
          const partOffset = offset;
          const etag = await run(
            this.uploadPart(grant, chunk, (loaded) => subscriber.next({ loaded: partOffset + loaded, total })),
          );
          if (etag) {
            etags.push({ etag, part: grant.part_number });
          }
          offset += length;
          if (offset >= total) {
            break;
          }
          grant = await run(this.beginUpload(path, apiKey, { part: grant.part_number + 1, parts: 1, ref }));
        }

        const result = await run(this.endUpload(path, apiKey, { action: 'end', ref, etags, size: total }));
        const finalFile: FilesFileEntity = { ...result, path: result?.path ?? path };
        subscriber.next({ loaded: total, total, path: finalFile.path, uniqueFileName: toUniqueFileName(finalFile) });
        subscriber.complete();
      };

      upload().catch((error: unknown) => subscriber.error(error));

      return () => {
        cancelled = true;
        current?.unsubscribe();
      };
    });
  }

  /**
   * URL donde se envían los bytes. Si hay proxy configurado para el host de la upload_uri, se reescribe
   * a la ruta del mismo dominio conservando ruta y query (la firma depende de ellas). Por ejemplo:
   *   https://s3.amazonaws.com/b/k?firma                          -> /mft-storage/b/k?firma
   *   https://files.uat.latam.equifax.com/integrations/b-2/uploads?x -> /mft-api/integrations/b-2/uploads?x
   */
  storageUrl(uploadUri: string): string {
    if (!/^https?:\/\//i.test(uploadUri)) {
      return uploadUri;
    }
    const url = new URL(uploadUri);
    const proxy = this.config.mftUploadProxies.find((p) => p.host === url.host);
    if (!proxy) {
      if (this.config.mftUploadProxies.length > 0) {
        console.warn(`[mft] La URL de subida es de ${url.host}, que no tiene proxy configurado.`);
      }
      return uploadUri;
    }
    return `${proxy.path.replace(/\/+$/, '')}${url.pathname}${url.search}`;
  }

  private filesUrl(resource: string, path: string): string {
    return `${this.config.filesBaseUrl.replace(/\/+$/, '')}${FILES_API}/${resource}/${encodeURIComponent(path)}`;
  }

  private filesHeaders(apiKey: string): HttpHeaders {
    return new HttpHeaders({ 'X-FilesAPI-Key': apiKey, Accept: 'application/json' });
  }

  /** Paso 1 (y siguientes partes): pide a Files.com dónde subir la parte. */
  private beginUpload(path: string, apiKey: string, params: Record<string, unknown>): Observable<FilesUploadPart> {
    return this.http
      .post<FilesUploadPart[]>(this.filesUrl('file_actions/begin_upload', path), params, {
        headers: this.filesHeaders(apiKey),
      })
      .pipe(
        map((parts) => {
          const part = parts?.[0];
          if (!part?.upload_uri || !part.ref) {
            throw new Error('Files.com no entregó la URL de subida.');
          }
          return part;
        }),
      );
  }

  /** Paso 2: envía los bytes de la parte a la URL prefirmada y devuelve su ETag. */
  private uploadPart(part: FilesUploadPart, chunk: Blob, onProgress: (loaded: number) => void): Observable<string | null> {
    const allowed = Object.entries(part.headers ?? {}).filter(
      ([name]) => !FORBIDDEN_UPLOAD_HEADERS.includes(name.toLowerCase()),
    );
    const headers = new HttpHeaders(Object.fromEntries(allowed));
    return this.http
      .request(part.http_method?.toUpperCase() || 'PUT', this.storageUrl(part.upload_uri), {
        body: chunk,
        headers,
        observe: 'events',
        reportProgress: true,
        responseType: 'text',
      })
      .pipe(
        tap((event) => {
          if (event.type === HttpEventType.UploadProgress) {
            onProgress(event.loaded);
          }
        }),
        filter((event): event is HttpResponse<string> => event.type === HttpEventType.Response),
        last(),
        map((response) => response.headers.get('ETag')),
      );
  }

  /** Paso 3: confirma la subida para que Files.com cree el archivo. */
  private endUpload(path: string, apiKey: string, params: Record<string, unknown>): Observable<FilesFileEntity> {
    return this.http.post<FilesFileEntity>(this.filesUrl('files', path), params, { headers: this.filesHeaders(apiKey) });
  }
}
