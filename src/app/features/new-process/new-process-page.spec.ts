import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';

import { ContextService } from '@core/services/context.service';
import { NotificationService } from '@core/services/notification.service';
import { NewProcessPage } from './new-process-page';
import { ProcessSubmissionService, SubmissionError, SubmissionState } from './process-submission.service';

/**
 * jsdom (entorno de Jest) no tiene DataTransfer ni DragEvent: se arma un evento con los
 * mismos campos que usa el componente (type, dataTransfer.files, preventDefault).
 */
function dragEvent(type: string, files: File[] = [], init: EventInit = {}): DragEvent {
  const event = new Event(type, { cancelable: true, ...init });
  Object.defineProperty(event, 'dataTransfer', { value: { files } });
  return event as DragEvent;
}

describe('NewProcessPage', () => {
  let submit: jest.Mock;
  let notification: jest.Mocked<NotificationService>;

  /** Espera a que termine el conteo de registros (lectura asíncrona del archivo). */
  async function settle(fixture: ComponentFixture<NewProcessPage>): Promise<void> {
    for (let i = 0; i < 20; i++) {
      await new Promise((resolve) => setTimeout(resolve));
      fixture.detectChanges();
      if (!(fixture.componentInstance as any).counting()) {
        return;
      }
    }
  }

  function render() {
    submit = jest.fn().mockReturnValue(of<SubmissionState>({ stage: 'session' }));
    notification = { success: jest.fn(), error: jest.fn() } as unknown as jest.Mocked<NotificationService>;
    TestBed.configureTestingModule({
      imports: [NewProcessPage],
      providers: [
        provideRouter([]),
        { provide: ProcessSubmissionService, useValue: { submit } },
        { provide: NotificationService, useValue: notification },
      ],
    });
    TestBed.inject(ContextService).setContext({ name: 'ORG', orchestrations: [{ name: 'm' }] }, { name: 'm' });
    const fixture = TestBed.createComponent(NewProcessPage);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    const selectFile = async (file: File) => {
      const input = el.querySelector<HTMLInputElement>('input[type=file]')!;
      Object.defineProperty(input, 'files', { value: [file], configurable: true });
      input.dispatchEvent(new Event('change'));
      await settle(fixture);
    };
    const processButton = () =>
      Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent?.trim() === 'Procesar')!;

    const dropFile = async (files: File[]) => {
      el.querySelector('.dropzone')!.dispatchEvent(dragEvent('drop', files));
      await settle(fixture);
    };

    return { fixture, el, selectFile, dropFile, processButton };
  }

  it('Procesar está deshabilitado sin archivo', () => {
    const { processButton } = render();
    expect(processButton().disabled).toBe(true);
  });

  it('muestra el error y no selecciona un archivo inválido', async () => {
    const { el, selectFile, processButton } = render();
    await selectFile(new File(['a;b'], 'datos.xlsx'));
    expect(el.textContent).toContain('El archivo debe estar en formato csv o txt.');
    expect(el.textContent).toContain('Ningún archivo seleccionado');
    expect(processButton().disabled).toBe(true);
  });

  it('cuenta los registros del csv (sin encabezado) y habilita Procesar', async () => {
    const { el, selectFile, processButton } = render();
    await selectFile(new File(['11111111-1;Juan\n22222222-2;Ana\n'], 'clientes.csv'));
    expect(el.textContent).toContain('clientes.csv');
    expect(el.textContent).toContain('2 registros');
    expect(processButton().disabled).toBe(false);
  });

  it('rechaza un csv que solo tiene líneas vacías', async () => {
    const { el, selectFile, processButton } = render();
    await selectFile(new File(['\n  \n'], 'clientes.csv'));
    expect(el.textContent).toContain('El archivo no debe venir vacío.');
    expect(processButton().disabled).toBe(true);
  });

  it('permite eliminar el archivo', async () => {
    const { fixture, el, selectFile, processButton } = render();
    await selectFile(new File(['a;1'], 'clientes.csv'));
    el.querySelector<HTMLButtonElement>('button[aria-label="Eliminar archivo"]')!.click();
    fixture.detectChanges();
    expect(el.textContent).toContain('Ningún archivo seleccionado');
    expect(processButton().disabled).toBe(true);
  });

  it('al procesar envía archivo y cantidad, muestra el avance, avisa y vuelve a Procesos Actuales', async () => {
    const { fixture, el, selectFile, processButton } = render();
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const states = new Subject<SubmissionState>();
    submit.mockReturnValue(states);
    const file = new File(['a;1\nb;2\nc;3'], 'clientes.csv');
    await selectFile(file);
    processButton().click();

    expect(submit).toHaveBeenCalledWith({ organization: 'ORG', orchestration: 'm', file, recordsQuantity: 3 });

    states.next({ stage: 'upload', percent: 45 });
    fixture.detectChanges();
    expect(el.textContent).toContain('Subiendo archivo a MFT… 45 %');
    expect(processButton().disabled).toBe(true);

    states.next({ stage: 'register' });
    fixture.detectChanges();
    expect(el.textContent).toContain('Registrando proceso…');

    states.complete();
    expect(notification.success).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/workboard']);
  });

  it('si el envío falla, muestra el mensaje de la etapa y se queda en la pantalla', async () => {
    const { selectFile, processButton } = render();
    submit.mockReturnValue(throwError(() => new SubmissionError('upload', new Error('x'))));
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await selectFile(new File(['a;1'], 'clientes.csv'));
    processButton().click();

    expect(notification.error).toHaveBeenCalledWith('No fue posible subir el archivo a MFT. Intente nuevamente.');
    expect(navigate).not.toHaveBeenCalled();
    expect(processButton().disabled).toBe(false);
  });

  describe('arrastrar y soltar', () => {
    it('un archivo soltado fuera de la zona no hace que el navegador abra el archivo', () => {
      render();
      for (const type of ['dragover', 'drop']) {
        const event = dragEvent(type, [new File(['a;1'], 'clientes.csv')], { bubbles: true });
        document.body.dispatchEvent(event);
        expect({ type, prevented: event.defaultPrevented }).toEqual({ type, prevented: true });
      }
    });

    it('marca la zona al arrastrar un archivo encima', () => {
      const { fixture, el } = render();
      const zone = el.querySelector('.dropzone')!;
      const over = dragEvent('dragover');
      zone.dispatchEvent(over);
      fixture.detectChanges();
      expect(over.defaultPrevented).toBe(true);
      expect(zone.classList).toContain('dropzone--active');
    });

    it('acepta un archivo soltado y cuenta sus registros', async () => {
      const { el, dropFile, processButton } = render();
      await dropFile([new File(['11111111-1;Juan\n22222222-2;Ana\n'], 'clientes.csv')]);
      expect(el.textContent).toContain('clientes.csv');
      expect(el.textContent).toContain('2 registros');
      expect(processButton().disabled).toBe(false);
    });

    it('valida el archivo soltado igual que el elegido', async () => {
      const { el, dropFile } = render();
      await dropFile([new File(['a;b'], 'datos.xlsx')]);
      expect(el.textContent).toContain('El archivo debe estar en formato csv o txt.');
    });

    it('si se sueltan varios archivos toma solo el primero', async () => {
      const { el, dropFile } = render();
      await dropFile([new File(['a;1'], 'primero.csv'), new File(['b;1'], 'segundo.csv')]);
      expect(el.textContent).toContain('primero.csv');
      expect(el.textContent).not.toContain('segundo.csv');
    });

    it('ignora archivos soltados mientras se sube', async () => {
      const { el, selectFile, dropFile, processButton } = render();
      const states = new Subject<SubmissionState>();
      submit.mockReturnValue(states);
      await selectFile(new File(['a;1'], 'clientes.csv'));
      processButton().click();
      states.next({ stage: 'session' });
      await dropFile([new File(['b;1'], 'otro.csv')]);
      expect(el.textContent).toContain('clientes.csv');
      expect(el.textContent).not.toContain('otro.csv');
    });
  });
});
