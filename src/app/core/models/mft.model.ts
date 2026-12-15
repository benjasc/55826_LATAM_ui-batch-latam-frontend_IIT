/**
 * Respuesta de Files.com a POST /api/rest/v1/file_actions/begin_upload/{path} (FileUploadPartEntity).
 * Solo los campos que usa la UI. Fuente: OpenAPI oficial (app.files.com/api/rest/v1/swagger_doc.json).
 */
export interface FilesUploadPart {
  /** Referencia de la subida: se reenvía al pedir más partes y al finalizar. */
  ref: string;
  /** Número de esta parte (empieza en 1). */
  part_number: number;
  /** Tamaño en bytes de esta parte. */
  partsize: number;
  /** URL prefirmada donde se envían los bytes (NO lleva la API key). */
  upload_uri: string;
  /** Método HTTP para enviar los bytes (normalmente PUT). */
  http_method: string;
  /** Headers adicionales que exige el almacenamiento para esta parte. */
  headers?: Record<string, string> | null;
}

/** Respuesta de Files.com al finalizar la subida (FileEntity), solo los campos que usa la UI. */
export interface FilesFileEntity {
  path: string;
  /** Nombre final del archivo. Puede diferir del subido si la carpeta lo renombra. */
  display_name?: string;
  size?: number;
}

/** Avance de la subida a MFT. `path` y `uniqueFileName` llegan solo al terminar. */
export interface MftUploadProgress {
  loaded: number;
  total: number;
  path?: string;
  /** Nombre único con que quedó el archivo en el bucket (sin `.rle`). */
  uniqueFileName?: string;
}
