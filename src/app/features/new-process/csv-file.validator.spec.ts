import { MAX_FILE_SIZE_BYTES, formatFileSize, toCsvFile, validateCsvFile } from './csv-file.validator';

function fakeFile(name: string, size: number): File {
  const file = new File(['x'], name);
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

describe('validateCsvFile', () => {
  it('acepta csv y txt (también con extensión en mayúsculas)', () => {
    expect(validateCsvFile(fakeFile('clientes.csv', 100))).toBeNull();
    expect(validateCsvFile(fakeFile('CLIENTES.CSV', 100))).toBeNull();
    expect(validateCsvFile(fakeFile('clientes.txt', 100))).toBeNull();
    expect(validateCsvFile(fakeFile('CLIENTES.TXT', 100))).toBeNull();
  });

  it('rechaza archivos que no son csv ni txt', () => {
    expect(validateCsvFile(fakeFile('clientes.xlsx', 100))).toContain('formato csv o txt');
    expect(validateCsvFile(fakeFile('clientes', 100))).toContain('formato csv o txt');
  });

  it('exige más de 3 letras en el nombre', () => {
    expect(validateCsvFile(fakeFile('abc.csv', 100))).toContain('más de 3 letras');
    expect(validateCsvFile(fakeFile('abcd.csv', 100))).toBeNull();
  });

  it('rechaza archivos vacíos', () => {
    expect(validateCsvFile(fakeFile('clientes.csv', 0))).toContain('vacío');
  });

  it('rechaza archivos de más de 400 MB', () => {
    expect(validateCsvFile(fakeFile('clientes.csv', MAX_FILE_SIZE_BYTES + 1))).toContain('400 MB');
  });

  it('formatea tamaños', () => {
    expect(formatFileSize(500)).toBe('500 bytes');
    expect(formatFileSize(1536)).toBe('1,5 KB');
  });
});

describe('toCsvFile', () => {
  it('renombra un .txt a .csv conservando el contenido', async () => {
    const csv = toCsvFile(new File(['a;1\nb;2'], 'Clientes.TXT'));
    expect(csv.name).toBe('Clientes.csv');
    expect(csv.type).toBe('text/csv');
    expect(await csv.text()).toBe('a;1\nb;2');
  });

  it('un .csv se usa tal cual', () => {
    const file = new File(['a'], 'clientes.csv');
    expect(toCsvFile(file)).toBe(file);
  });
});
