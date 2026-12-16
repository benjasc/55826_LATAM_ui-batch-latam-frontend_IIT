import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, viewChild } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatPaginator, MatPaginatorModule } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { of } from 'rxjs';

import { BatchProcess, SearchScope } from '@core/models/batch-process.model';
import { BatchProcessService } from '@core/services/batch-process.service';
import { ContextService } from '@core/services/context.service';
import { UserService } from '@core/services/user.service';
import { PageHeading } from '@shared/components/page-heading/page-heading';
import { ProcessTimespan } from '@shared/components/process-timespan/process-timespan';
import { StatusBadge } from '@shared/components/status-badge/status-badge';
import { MAX_RANGE_DAYS, dateRangeValidator } from './date-range.validator';

/** Filtros confirmados al presionar Buscar. */
interface SearchFilters {
  startDate: Date;
  endDate: Date;
  scope: SearchScope;
  userId: string | null;
}

/** Opciones de "Ver" para el administrador. */
const SCOPE_OPTIONS: { value: SearchScope; label: string }[] = [
  { value: 'mine', label: 'Mis procesos' },
  { value: 'all', label: 'Todos los usuarios' },
  { value: 'user', label: 'Un usuario' },
];

const BASE_COLUMNS = ['number', 'fileName', 'recordsQuantity', 'timespan', 'status'];

/** Con "Un usuario" es obligatorio elegir el usuario. */
function userRequiredForUserScope(group: AbstractControl): ValidationErrors | null {
  const scope = group.get('scope')?.value as SearchScope;
  const userId = group.get('userId')?.value as string | null;
  return scope === 'user' && !userId ? { userRequired: true } : null;
}

interface SearchRow extends BatchProcess {
  number: number;
}

@Component({
  selector: 'app-search-page',
  imports: [
    DecimalPipe,
    ReactiveFormsModule,
    MatButtonModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatInputModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatSelectModule,
    MatTableModule,
    PageHeading,
    ProcessTimespan,
    StatusBadge,
  ],
  templateUrl: './search-page.html',
  styleUrl: './search-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SearchPage {
  private readonly processService = inject(BatchProcessService);
  private readonly userService = inject(UserService);
  private readonly context = inject(ContextService);

  protected readonly maxRangeDays = MAX_RANGE_DAYS;
  protected readonly today = new Date();
  protected readonly isAdmin = this.userService.isAdmin;
  protected readonly scopeOptions = SCOPE_OPTIONS;
  protected readonly pageSizeOptions = [15, 30, 50];

  protected readonly form = new FormGroup(
    {
      startDate: new FormControl<Date | null>(null, Validators.required),
      endDate: new FormControl<Date | null>(null, Validators.required),
      /** Solo admin puede cambiarlo; un usuario normal siempre busca sus procesos. */
      scope: new FormControl<SearchScope>('mine', { nonNullable: true }),
      userId: new FormControl<string | null>(null),
    },
    { validators: [dateRangeValidator(), userRequiredForUserScope] },
  );

  private readonly scope = toSignal(this.form.controls.scope.valueChanges, { initialValue: 'mine' as SearchScope });
  protected readonly showUserSelect = computed(() => this.isAdmin() && this.scope() === 'user');

  /** Usuarios con procesos en la organización/orquestación activa (solo se cargan para el admin). */
  protected readonly users = rxResource({
    params: () => {
      const organization = this.context.organization();
      const orchestration = this.context.orchestration();
      return this.isAdmin() && organization && orchestration
        ? { organization: organization.name, orchestration: orchestration.name }
        : undefined;
    },
    stream: ({ params }) =>
      params ? this.userService.getOrganizationUsers(params.organization, params.orchestration) : of([]),
  });

  /** null = todavía no se ha buscado (o se presionó Limpiar). */
  private readonly filters = signal<SearchFilters | null>(null);
  protected readonly searched = computed(() => this.filters() !== null);
  /** Con procesos de otros usuarios se agrega la columna "Usuario". */
  protected readonly displayedColumns = computed(() =>
    this.filters()?.scope && this.filters()?.scope !== 'mine' ? [...BASE_COLUMNS, 'user'] : BASE_COLUMNS,
  );

  /** Se vuelve a ejecutar al buscar y al cambiar de organización/orquestación. */
  protected readonly results = rxResource({
    params: () => {
      const filters = this.filters();
      const organization = this.context.organization();
      const orchestration = this.context.orchestration();
      return filters && organization && orchestration
        ? { ...filters, organization: organization.name, orchestration: orchestration.name }
        : undefined;
    },
    stream: ({ params }) => (params ? this.processService.searchProcesses(params) : of([])),
  });

  /** Orden cronológico: el No. 1 es el más antiguo del rango. */
  protected readonly rows = computed<SearchRow[]>(() => {
    const list = this.results.hasValue() ? this.results.value() : [];
    return [...list]
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((process, index) => ({ ...process, number: index + 1 }));
  });

  protected readonly dataSource = new MatTableDataSource<SearchRow>([]);
  private readonly paginator = viewChild(MatPaginator);

  constructor() {
    effect(() => {
      this.dataSource.data = this.rows();
    });
    effect(() => {
      this.dataSource.paginator = this.paginator() ?? null;
    });
  }

  protected search(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { startDate, endDate, scope, userId } = this.form.getRawValue();
    // Un usuario sin rol admin siempre busca sus procesos (el backend también lo exige).
    const effectiveScope: SearchScope = this.isAdmin() ? scope : 'mine';
    this.filters.set({
      startDate: startDate!,
      endDate: endDate!,
      scope: effectiveScope,
      userId: effectiveScope === 'user' ? userId : null,
    });
  }

  protected clear(): void {
    this.form.reset();
    this.filters.set(null);
  }
}
