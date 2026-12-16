import { DOCUMENT, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  NgZone,
  computed,
  effect,
  inject,
  viewChild,
} from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginator, MatPaginatorModule } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { RouterLink } from '@angular/router';
import { filter, fromEvent, interval, merge, of } from 'rxjs';

import {
  BatchProcess,
  canDownloadObservations,
  canDownloadOutput,
} from '@core/models/batch-process.model';
import { BatchProcessService } from '@core/services/batch-process.service';
import { ContextService } from '@core/services/context.service';
import { PageHeading } from '@shared/components/page-heading/page-heading';
import { ProcessTimespan } from '@shared/components/process-timespan/process-timespan';
import { StatusBadge } from '@shared/components/status-badge/status-badge';
import { saveFile, withSuffix } from '@shared/utils/save-file';
import { summarizeProcesses } from './process-summary';

/** Cada cuánto se recarga sola la lista de procesos. */
export const WORKBOARD_REFRESH_MS = 15_000;

/** Fila de la tabla: proceso + número correlativo y permisos de descarga ya calculados. */
interface WorkboardRow extends BatchProcess {
  number: number;
  outputEnabled: boolean;
  observationsEnabled: boolean;
}

@Component({
  selector: 'app-workboard-page',
  imports: [
    DecimalPipe,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatTableModule,
    PageHeading,
    ProcessTimespan,
    StatusBadge,
  ],
  templateUrl: './workboard-page.html',
  styleUrl: './workboard-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WorkboardPage {
  private readonly processService = inject(BatchProcessService);
  private readonly context = inject(ContextService);

  protected readonly displayedColumns = [
    'number',
    'fileName',
    'recordsQuantity',
    'timespan',
    'status',
    'output',
    'observations',
  ];
  protected readonly pageSizeOptions = [15, 30, 50];
  private readonly document = inject(DOCUMENT);
  private readonly zone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);

  /**
   * Procesos del usuario (el backend los filtra por el usuario del token).
   * Se recarga sola al cambiar la organización u orquestación, y cada WORKBOARD_REFRESH_MS.
   */
  protected readonly processes = rxResource({
    params: () => {
      const organization = this.context.organization();
      const orchestration = this.context.orchestration();
      return organization && orchestration
        ? { organization: organization.name, orchestration: orchestration.name }
        : undefined;
    },
    stream: ({ params }) =>
      params ? this.processService.getProcesses(params.organization, params.orchestration) : of([]),
  });

  /** Barra de carga solo cuando no hay datos que mostrar: la recarga automática no hace parpadear la tabla. */
  protected readonly showLoading = computed(() => this.processes.isLoading() && !this.processes.hasValue());

  /** Más recientes primero; el número correlativo más alto es el más reciente. */
  protected readonly rows = computed<WorkboardRow[]>(() => {
    const list = this.processes.hasValue() ? this.processes.value() : [];
    return [...list]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id)
      .map((process, index, sorted) => ({
        ...process,
        number: sorted.length - index,
        outputEnabled: canDownloadOutput(process),
        observationsEnabled: canDownloadObservations(process),
      }));
  });

  /** Contadores del resumen, con el color de borde de cada estado. */
  protected readonly summaryItems = computed(() => {
    const summary = summarizeProcesses(this.processes.hasValue() ? this.processes.value() : []);
    return [
      { label: 'Total', value: summary.total, color: 'var(--border-color)' },
      { label: 'En curso', value: summary.inProgress, color: 'var(--brand-orange)' },
      { label: 'Finalizados', value: summary.finished, color: 'var(--success)' },
      { label: 'Cancelados', value: summary.cancelled, color: 'var(--brand-red)' },
    ];
  });

  protected readonly dataSource = new MatTableDataSource<WorkboardRow>([]);
  /** Reutiliza las filas entre recargas: las animaciones de estado no se reinician cada 15 s. */
  protected readonly trackById = (_: number, row: WorkboardRow): number => row.id;
  private readonly paginator = viewChild(MatPaginator);

  constructor() {
    effect(() => {
      this.dataSource.data = this.rows();
    });
    effect(() => {
      this.dataSource.paginator = this.paginator() ?? null;
    });

    // Recarga periódica, solo con la pestaña visible; al volver a la pestaña recarga de inmediato.
    // Fuera de la zona de Angular: un setInterval dentro de ella deja la app "inestable" para siempre.
    this.zone.runOutsideAngular(() =>
      merge(interval(WORKBOARD_REFRESH_MS), fromEvent(this.document, 'visibilitychange'))
        .pipe(
          filter(() => this.document.visibilityState === 'visible' && !this.processes.isLoading()),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe(() => this.zone.run(() => this.processes.reload())),
    );
  }

  protected refresh(): void {
    this.processes.reload();
  }

  protected downloadOutput(row: WorkboardRow): void {
    this.processService
      .downloadOutput(row)
      .subscribe((blob) => saveFile(blob, row.successFileName ?? withSuffix(row.fileName, 'salida', 'csv')));
  }

  protected downloadObservations(row: WorkboardRow): void {
    this.processService
      .downloadObservations(row)
      .subscribe((blob) => saveFile(blob, row.errorFileName ?? withSuffix(row.fileName, 'observaciones', 'txt')));
  }
}
