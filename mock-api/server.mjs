// Backend simulado (mock) de ui-batch-latam-backend + Files.com (MFT) para desarrollo local, sin dependencias.
//
//   npm run mock:api                        -> http://localhost:8080 con 2 s de demora
//   MOCK_DELAY_MS=0 npm run mock:api        -> sin demora (PowerShell: $env:MOCK_DELAY_MS=0; npm run mock:api)
//   MOCK_PORT=8081 npm run mock:api         -> otro puerto
//
// Para usar también el Files.com simulado, levanta la UI con: npm run start:mock
// (con npm start, la UI sube a Files.com de UAT).
//
// Los datos iniciales están en mock-api/data/*.json. Los procesos creados y los archivos subidos
// se guardan en memoria mientras el mock esté corriendo (al reiniciarlo vuelve a los datos iniciales).
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const PORT = Number(process.env.MOCK_PORT ?? 8080);
const DELAY_MS = Number(process.env.MOCK_DELAY_MS ?? 2000);
const DATA_DIR = fileURLToPath(new URL('./data/', import.meta.url));

/** API key de Files.com que entrega /api/mft/session (texto plano). */
const MOCK_FILES_API_KEY = 'mock-files-api-key-2703be8a183863aa';
/** Tamaño de parte del Files.com simulado (1 MB) para probar subidas en varias partes. */
const MOCK_PART_SIZE = 1024 * 1024;

/** Lee un JSON de mock-api/data en cada request (se puede editar sin reiniciar). */
const readData = (file) => JSON.parse(readFileSync(`${DATA_DIR}${file}`, 'utf8'));

/** "Base de datos" en memoria de procesos batch (inicializada desde batch-processes.json). */
const processes = readData('batch-processes.json');
/** Subidas en curso a Files.com: ref -> { path, size, parts: Map<part, bytes> }. */
const uploads = new Map();
/** Archivos "guardados" en Files.com: path -> size. */
const mftFiles = new Map();

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Lee organization/orchestration de los headers (requeridos por los endpoints de procesos). */
function contextFrom(req) {
  const organization = req.headers.organization;
  const orchestration = req.headers.orchestration;
  return organization && orchestration ? { organization, orchestration } : null;
}

const MISSING_CONTEXT = { status: 400, body: { message: 'Faltan los headers organization y orchestration.' } };

/**
 * Usuario "del token" en el mock (el mock no lee el JWT). Es admin: así se prueban todas las opciones de
 * búsqueda. Las reglas reales de rol las aplica el backend.
 */
const MOCK_USER = { userId: 'usuario.demo', userName: 'Usuario Demo' };

const sameContext = (p, context) =>
  p.organization.toLowerCase() === context.organization.toLowerCase() &&
  p.orchestration.toLowerCase() === context.orchestration.toLowerCase();

/** "dd/MM/yyyy" -> Date (medianoche local del equipo; el mock ignora timeZone y usa la hora del PC). */
function parseDay(text) {
  if (text === undefined || text === null) return null;
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!match) return undefined;
  const date = new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]));
  return date.getDate() === Number(match[1]) ? date : undefined;
}

function beginUploadPart(ref, partNumber) {
  return [
    {
      ref,
      part_number: partNumber,
      partsize: MOCK_PART_SIZE,
      upload_uri: `/mock-files-storage/${ref}/${partNumber}`,
      http_method: 'PUT',
      headers: {},
      parallel_parts: false,
      retry_parts: true,
    },
  ];
}

/**
 * Rutas: [método, patrón, autenticación, handler(req, body, params) => { status, body, headers? }].
 * Autenticación: 'bearer' (token del backend), 'files' (X-FilesAPI-Key) o 'none' (URL prefirmada).
 */
const ROUTES = [
  // ---------- ui-batch-latam-backend ----------
  ['GET', /^\/ui-batch-latam-backend\/api\/organizations$/, 'bearer', () => ({
    status: 200,
    body: readData('organizations.json'),
  })],

  ['GET', /^\/ui-batch-latam-backend\/api\/listall$/, 'bearer', (req) => {
    const context = contextFrom(req);
    if (!context) return MISSING_CONTEXT;
    const list = processes
      .filter((p) => sameContext(p, context) && p.userId === MOCK_USER.userId)
      .sort((a, b) => b.id - a.id);
    return { status: 200, body: list };
  }],

  // Búsqueda: { startDate, endDate (dd/MM/yyyy), allUsers?, userId?, timeZone? }
  ['POST', /^\/ui-batch-latam-backend\/api\/batch-processes\/search$/, 'bearer', (req, body) => {
    const context = contextFrom(req);
    if (!context) return MISSING_CONTEXT;
    const json = body ? JSON.parse(body.toString('utf8')) : {};
    if (json.allUsers === true && json.userId) {
      return { status: 400, body: { detail: 'allUsers and userId cannot be combined' } };
    }
    const start = parseDay(json.startDate);
    const end = parseDay(json.endDate);
    if (start === undefined || end === undefined) {
      return { status: 400, body: { detail: 'Las fechas deben tener formato dd/MM/yyyy' } };
    }
    const endExclusive = end ? new Date(end.getFullYear(), end.getMonth(), end.getDate() + 1) : null;
    const target = json.allUsers === true ? null : json.userId || MOCK_USER.userId;
    const list = processes
      .filter((p) => sameContext(p, context))
      .filter((p) => target === null || p.userId === target)
      .filter((p) => {
        const created = new Date(p.createdAt);
        return (!start || created >= start) && (!endExclusive || created < endExclusive);
      })
      .sort((a, b) => b.id - a.id);
    return { status: 200, body: list };
  }],

  // Usuarios con procesos en la organización/orquestación (selector "Un usuario" del admin)
  ['GET', /^\/ui-batch-latam-backend\/api\/batch-processes\/users$/, 'bearer', (req) => {
    const context = contextFrom(req);
    if (!context) return MISSING_CONTEXT;
    const users = new Map();
    processes
      .filter((p) => sameContext(p, context) && p.userId)
      .forEach((p) => users.set(p.userId, { userId: p.userId, name: p.userName ?? null }));
    const list = [...users.values()].sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '') || a.userId.localeCompare(b.userId));
    return { status: 200, body: list };
  }],

  ['POST', /^\/ui-batch-latam-backend\/api\/batch-processes$/, 'bearer', (req, body) => {
    const context = contextFrom(req);
    if (!context) return MISSING_CONTEXT;
    const json = body ? JSON.parse(body.toString('utf8')) : undefined;
    if (
      !json?.fileName ||
      !json?.uniqueFileName ||
      !Number.isInteger(json.recordsQuantity) ||
      json.recordsQuantity < 0
    ) {
      return {
        status: 400,
        body: { message: 'Body inválido: se espera { fileName, uniqueFileName, recordsQuantity >= 0 }.' },
      };
    }
    const created = {
      id: Math.max(0, ...processes.map((p) => p.id)) + 1,
      fileName: json.fileName,
      fileProcess: null,
      recordsQuantity: json.recordsQuantity,
      createdAt: new Date().toISOString(),
      processDate: null,
      processEndDate: null,
      uniqueFileName: json.uniqueFileName,
      statusCode: '001',
      status: 'PENDIENTE',
      ...context,
      userId: MOCK_USER.userId,
      userName: MOCK_USER.userName,
      hasErrors: null,
      errorFilename: null,
      hasSuccess: null,
      successFilename: null,
    };
    processes.push(created);
    // Igual que el backend real: la respuesta del POST trae solo algunos campos.
    const { id, fileName, recordsQuantity, statusCode, status, organization, orchestration } = created;
    return { status: 200, body: { id, fileName, recordsQuantity, statusCode, status, organization, orchestration } };
  }],

  ['GET', /^\/ui-batch-latam-backend\/api\/mft\/session$/, 'bearer', () => ({
    status: 200,
    text: MOCK_FILES_API_KEY,
  })],

  // ---------- Files.com simulado (MFT) ----------
  // 1. begin_upload: primera parte (size) o siguientes (part + ref)
  ['POST', /^\/api\/rest\/v1\/file_actions\/begin_upload\/(.+)$/, 'files', (req, body, [encodedPath]) => {
    const path = decodeURIComponent(encodedPath);
    const json = body ? JSON.parse(body.toString('utf8')) : {};
    if (json.ref) {
      const upload = uploads.get(json.ref);
      if (!upload) return { status: 404, body: { type: 'not-found/file-upload-not-found' } };
      return { status: 200, body: beginUploadPart(json.ref, json.part) };
    }
    const ref = `put-${randomUUID()}`;
    uploads.set(ref, { path, size: json.size, parts: new Map() });
    return { status: 200, body: beginUploadPart(ref, 1) };
  }],

  // 2. URL "prefirmada": recibe los bytes de una parte y devuelve un ETag
  ['PUT', /^\/mock-files-storage\/([^/]+)\/(\d+)$/, 'none', (req, body, [ref, part]) => {
    const upload = uploads.get(ref);
    if (!upload) return { status: 404, body: { message: 'Subida no encontrada' } };
    upload.parts.set(Number(part), body?.length ?? 0);
    return { status: 200, text: '', headers: { ETag: `"etag-${ref.slice(4, 12)}-${part}"` } };
  }],

  // 3. end: confirma la subida
  ['POST', /^\/api\/rest\/v1\/files\/(.+)$/, 'files', (req, body, [encodedPath]) => {
    const path = decodeURIComponent(encodedPath);
    const json = body ? JSON.parse(body.toString('utf8')) : {};
    const upload = uploads.get(json.ref);
    if (json.action !== 'end' || !upload) {
      return { status: 400, body: { type: 'bad-request', title: 'Se esperaba action=end con un ref válido' } };
    }
    const received = [...upload.parts.values()].reduce((sum, bytes) => sum + bytes, 0);
    if (received !== json.size) {
      return { status: 422, body: { type: 'processing-failure/file-not-uploaded', title: `Se recibieron ${received} de ${json.size} bytes` } };
    }
    uploads.delete(json.ref);
    mftFiles.set(path, received); // sobrescribe si ya existía (mismo comportamiento por defecto de Files.com)
    console.log(`    [MFT] Archivo guardado: /${path} (${received} bytes, ${upload.parts.size} parte(s))`);
    return { status: 201, body: { path, display_name: path.split('/').pop(), type: 'file', size: received } };
  }],
];

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, organization, orchestration, X-FilesAPI-Key',
  'Access-Control-Expose-Headers': 'ETag',
};

function send(res, status, { body, text, headers } = {}) {
  const isText = text !== undefined;
  res.writeHead(status, {
    'Content-Type': isText ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8',
    ...CORS_HEADERS,
    ...headers,
  });
  res.end(isText ? text : body === undefined ? '' : JSON.stringify(body));
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return chunks.length ? Buffer.concat(chunks) : undefined;
}

function isAuthorized(req, auth) {
  if (auth === 'bearer') return /^Bearer\s+\S+/.test(req.headers.authorization ?? '');
  if (auth === 'files') return req.headers['x-filesapi-key'] === MOCK_FILES_API_KEY;
  return true;
}

createServer(async (req, res) => {
  const path = (req.url ?? '').split('?')[0];
  const key = `${req.method} ${path}`;
  const started = Date.now();
  const log = (status) => console.log(`${new Date().toLocaleTimeString()}  ${key}  -> ${status} (${Date.now() - started} ms)`);

  if (req.method === 'OPTIONS') {
    send(res, 204);
    return;
  }

  const body = await readBody(req);
  await sleep(DELAY_MS);

  for (const [method, pattern, auth, handler] of ROUTES) {
    const match = req.method === method ? path.match(pattern) : null;
    if (!match) continue;

    if (!isAuthorized(req, auth)) {
      const message = auth === 'files' ? 'X-FilesAPI-Key inválida' : 'Falta el token (Authorization: Bearer ...)';
      send(res, 401, { body: { message } });
      log(401);
      return;
    }
    try {
      const { status, ...response } = handler(req, body, match.slice(1));
      send(res, status, response);
      log(status);
    } catch (error) {
      send(res, 500, { body: { message: error.message } });
      log(500);
    }
    return;
  }

  send(res, 404, { body: { message: `Ruta no simulada: ${key}` } });
  log(404);
}).listen(PORT, () => {
  console.log(`Mock de ui-batch-latam-backend + Files.com en http://localhost:${PORT} (demora: ${DELAY_MS} ms)`);
  ROUTES.forEach(([method, pattern]) => console.log(`  ${method} ${pattern.source}`));
});
