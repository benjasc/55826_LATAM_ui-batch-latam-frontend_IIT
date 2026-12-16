import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router, RouterLink } from '@angular/router';

import { ContextService } from '@core/services/context.service';
import { NotificationService } from '@core/services/notification.service';
import { PageHeading } from '@shared/components/page-heading/page-heading';
import { countCsvRecords } from './count-csv-records';
import { formatFileSize, validateCsvFile } from './csv-file.validator';
import { ProcessSubmissionService, SubmissionState, submissionErrorMessage } from './process-submission.service';

@Component({
  selector: 'app-new-process-page',
  imports: [
    DecimalPipe,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    MatTooltipModule,
    PageHeading,
  ],
  templateUrl: './new-process-page.html',
  styleUrl: './new-process-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    // Un archivo soltado fuera de la zona no debe hacer que el navegador lo abra y salga de la app.
    '(window:dragover)': 'preventBrowserDrop($event)',
    '(window:drop)': 'preventBrowserDrop($event)',
  },
})
export class NewProcessPage {
  private readonly submission = inject(ProcessSubmissionService);
  private readonly context = inject(ContextService);
  private readonly notification = inject(NotificationService);
  private readonly router = inject(Router);

  private readonly fileInput = viewChild.required<ElementRef<HTMLInputElement>>('fileInput');

  protected readonly file = signal<File | null>(null);
  /** Registros del CSV, contados en el navegador (null mientras no hay archivo o se está contando). */
  protected readonly recordsQuantity = signal<number | null>(null);
  protected readonly counting = signal(false);
  protected readonly fileError = signal<string | null>(null);
  /** Hay un archivo arrastrándose sobre la zona. */
  protected readonly dragging = signal(false);
  /** Estado del envío (obtener key → subir a MFT → registrar). null = sin envío en curso. */
  protected readonly submissionState = signal<SubmissionState | null>(null);
  protected readonly uploading = computed(() => this.submissionState() !== null);
  /** Texto de la etapa actual del envío. */
  protected readonly stageText = computed(() => {
    const state = this.submissionState();
    switch (state?.stage) {
      case 'session':
        return 'Preparando la subida a MFT…';
      case 'upload':
        return `Subiendo archivo a MFT… ${state.percent} %`;
      case 'register':
      case 'done':
        return 'Registrando proceso…';
      default:
        return '';
    }
  });
  /** Porcentaje de la barra (solo en la etapa de subida; en las demás la barra es indeterminada). */
  protected readonly uploadPercent = computed(() => {
    const state = this.submissionState();
    return state?.stage === 'upload' ? state.percent : null;
  });

  /** Evita que el conteo de un archivo anterior pise al del archivo recién elegido. */
  private selectionId = 0;

  protected readonly fileSize = computed(() => {
    const file = this.file();
    return file ? formatFileSize(file.size) : '';
  });
  protected readonly canFinish = computed(
    () => !!this.file() && this.recordsQuantity() !== null && !this.counting() && !this.uploading(),
  );

  protected readonly requirements = [
    'El archivo no debe venir vacío.',
    'El archivo debe estar en formato csv o txt.',
    'El nombre del archivo debe tener más de 3 letras, además de su extensión.',
  ];

  protected openFilePicker(): void {
    this.fileInput().nativeElement.click();
  }

  protected async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const selected = input.files?.[0] ?? null;
    // Limpia el input para poder volver a elegir el mismo archivo.
    input.value = '';
    if (selected) {
      await this.selectFile(selected);
    }
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    if (!this.uploading()) {
      this.dragging.set(true);
    }
  }

  protected preventBrowserDrop(event: DragEvent): void {
    event.preventDefault();
  }

  protected onDragLeave(): void {
    this.dragging.set(false);
  }

  /** Archivo soltado en la zona: se ignora durante la subida; con varios, se toma solo el primero. */
  protected async onDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    this.dragging.set(false);
    const dropped = event.dataTransfer?.files[0];
    if (this.uploading() || !dropped) {
      return;
    }
    await this.selectFile(dropped);
  }

  /** Valida el archivo y cuenta sus registros (mismo camino para el botón y para soltar). */
  private async selectFile(selected: File): Promise<void> {
    const selection = ++this.selectionId;
    this.recordsQuantity.set(null);

    const error = validateCsvFile(selected);
    if (error) {
      this.rejectFile(error);
      return;
    }

    this.fileError.set(null);
    this.file.set(selected);
    this.counting.set(true);
    try {
      const records = await countCsvRecords(selected);
      if (selection !== this.selectionId) {
        return; // El usuario ya eligió otro archivo.
      }
      if (records === 0) {
        this.rejectFile('El archivo no debe venir vacío.');
        return;
      }
      this.recordsQuantity.set(records);
    } catch {
      if (selection === this.selectionId) {
        this.rejectFile('No fue posible leer el archivo.');
      }
    } finally {
      if (selection === this.selectionId) {
        this.counting.set(false);
      }
    }
  }

  protected removeFile(): void {
    this.selectionId++;
    this.file.set(null);
    this.recordsQuantity.set(null);
    this.counting.set(false);
    this.fileError.set(null);
  }

  protected finish(): void {
    const file = this.file();
    const records = this.recordsQuantity();
    const organization = this.context.organization();
    const orchestration = this.context.orchestration();
    if (!file || records === null || !organization || !orchestration || !this.canFinish()) {
      return;
    }

    this.submission
      .submit({ organization: organization.name, orchestration: orchestration.name, file, recordsQuantity: records })
      .subscribe({
        next: (state) => this.submissionState.set(state),
        complete: () => {
          this.submissionState.set(null);
          this.notification.success('El archivo se subió a MFT y el proceso se creó con éxito.');
          void this.router.navigate(['/workboard']);
        },
        error: (error: unknown) => {
          this.submissionState.set(null);
          this.notification.error(submissionErrorMessage(error));
        },
      });
  }

  private rejectFile(message: string): void {
    this.fileError.set(message);
    this.file.set(null);
    this.recordsQuantity.set(null);
    this.counting.set(false);
  }
}
