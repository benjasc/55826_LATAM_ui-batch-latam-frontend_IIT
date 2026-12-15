import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { StatusTone, statusTone } from '@core/models/batch-process.model';

/** Estados en curso: el punto emite una onda animada. */
const ACTIVE_TONES: readonly StatusTone[] = ['validation', 'execution'];

/** Estados sin resultado todavía (o desconocidos): punto hueco. */
const HOLLOW_TONES: readonly StatusTone[] = ['pending', 'unknown'];

/**
 * Etiqueta de estado de un proceso batch.
 * El texto es el que envía el API (status); el color y el punto se eligen según el código (statusCode).
 */
@Component({
  selector: 'app-status-badge',
  template: `
    <span [class]="'badge badge--' + tone()" [class.badge--active]="active()">
      <span class="badge__dot" [class.badge__dot--hollow]="hollow()" aria-hidden="true"></span>
      <span class="badge__label">{{ label() || 'Desconocido' }}</span>
    </span>
  `,
  styleUrl: './status-badge.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatusBadge {
  /** Código de estado (statusCode), por ejemplo "001". */
  readonly status = input.required<string>();
  /** Nombre del estado (status), por ejemplo "PENDIENTE". */
  readonly label = input.required<string>();

  protected readonly tone = computed(() => statusTone(this.status()));
  protected readonly active = computed(() => ACTIVE_TONES.includes(this.tone()));
  protected readonly hollow = computed(() => HOLLOW_TONES.includes(this.tone()));
}
