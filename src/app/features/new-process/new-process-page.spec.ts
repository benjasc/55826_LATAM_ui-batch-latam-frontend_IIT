import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';

import { ContextService } from '@core/services/context.service';
import { NotificationService } from '@core/services/notification.service';
import { NewProcessPage } from './new-process-page';
import { ProcessSubmissionService, SubmissionError, SubmissionState } from './process-submission.service';

describe('NewProcessPage', () => {
  let submit: jasmine.Spy;
  let notification: jasmine.SpyObj<NotificationService>;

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
    submit = jasmine.createSpy('submit').and.returnValue(of<SubmissionState>({ stage: 'session' }));
    notification = jasmine.createSpyObj('NotificationService', ['success', 'error']);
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
      const transfer = new DataTransfer();
      transfer.items.add(file);
      input.files = transfer.files;
      input.dispatchEvent(new Event('change'));
      await settle(fixture);
    };
    const finishButton = () =>
      Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent?.includes('Finalizar'))!;

    return { fixture, el, selectFile, finishButton };
  }

  it('Finalizar está deshabilitado sin archivo', () => {
    const { finishButton } = render();
    expect(finishButton().disabled).toBeTrue();
  });

  it('muestra el error y no selecciona un archivo inválido', async () => {
    const { el, selectFile, finishButton } = render();
    await selectFile(new File(['a;b'], 'datos.xlsx'));
    expect(el.textContent).toContain('El archivo debe estar en formato csv o txt.');
    expect(el.textContent).toContain('Ningún archivo seleccionado');
    expect(finishButton().disabled).toBeTrue();
  });

  it('cuenta los registros del csv (sin encabezado) y habilita Finalizar', async () => {
    const { el, selectFile, finishButton } = render();
    await selectFile(new File(['11111111-1;Juan\n22222222-2;Ana\n'], 'clientes.csv'));
    expect(el.textContent).toContain('clientes.csv');
    expect(el.textContent).toContain('2 registros');
    expect(finishButton().disabled).toBeFalse();
  });

  it('rechaza un csv que solo tiene líneas vacías', async () => {
    const { el, selectFile, finishButton } = render();
    await selectFile(new File(['\n  \n'], 'clientes.csv'));
    expect(el.textContent).toContain('El archivo no debe venir vacío.');
    expect(finishButton().disabled).toBeTrue();
  });

  it('permite eliminar el archivo', async () => {
    const { fixture, el, selectFile, finishButton } = render();
    await selectFile(new File(['a;1'], 'clientes.csv'));
    el.querySelector<HTMLButtonElement>('button[aria-label="Eliminar archivo"]')!.click();
    fixture.detectChanges();
    expect(el.textContent).toContain('Ningún archivo seleccionado');
    expect(finishButton().disabled).toBeTrue();
  });

  it('al finalizar envía archivo y cantidad, muestra el avance, avisa y vuelve a la Pizarra', async () => {
    const { fixture, el, selectFile, finishButton } = render();
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const states = new Subject<SubmissionState>();
    submit.and.returnValue(states);
    const file = new File(['a;1\nb;2\nc;3'], 'clientes.csv');
    await selectFile(file);
    finishButton().click();

    expect(submit).toHaveBeenCalledWith({ organization: 'ORG', orchestration: 'm', file, recordsQuantity: 3 });

    states.next({ stage: 'upload', percent: 45 });
    fixture.detectChanges();
    expect(el.textContent).toContain('Subiendo archivo a MFT… 45 %');
    expect(finishButton().disabled).toBeTrue();

    states.next({ stage: 'register' });
    fixture.detectChanges();
    expect(el.textContent).toContain('Registrando proceso…');

    states.complete();
    expect(notification.success).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/workboard']);
  });

  it('si el envío falla, muestra el mensaje de la etapa y se queda en la pantalla', async () => {
    const { selectFile, finishButton } = render();
    submit.and.returnValue(throwError(() => new SubmissionError('upload', new Error('x'))));
    const navigate = spyOn(TestBed.inject(Router), 'navigate');
    await selectFile(new File(['a;1'], 'clientes.csv'));
    finishButton().click();

    expect(notification.error).toHaveBeenCalledWith('No fue posible subir el archivo a MFT. Intente nuevamente.');
    expect(navigate).not.toHaveBeenCalled();
    expect(finishButton().disabled).toBeFalse();
  });
});
