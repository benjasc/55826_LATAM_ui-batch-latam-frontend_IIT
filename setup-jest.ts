// Entorno de pruebas de Angular con zone.js (la app usa zone.js, ver angular.json > polyfills).
import { setupZoneTestEnv } from 'jest-preset-angular/setup-env/zone';
import { ReadableStream } from 'node:stream/web';
import { TextDecoder, TextEncoder } from 'node:util';

setupZoneTestEnv();

// jsdom (el "navegador" de Jest) no trae algunas APIs que sí tienen los navegadores reales.
// Solo afecta a las pruebas: el código de la app no cambia.
Object.assign(globalThis, { TextEncoder, TextDecoder });

/** Lee un Blob de jsdom como bytes (jsdom sí implementa FileReader). */
function readBytes(blob: Blob): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

if (!Blob.prototype.text) {
  Blob.prototype.text = async function (this: Blob) {
    return new TextDecoder().decode(await readBytes(this));
  };
}

if (!Blob.prototype.stream) {
  Blob.prototype.stream = function (this: Blob) {
    const bytes = readBytes(this);
    return new ReadableStream<Uint8Array>({
      async start(controller) {
        controller.enqueue(await bytes);
        controller.close();
      },
    }) as unknown as ReturnType<Blob['stream']>;
  };
}
