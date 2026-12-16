import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { describeTimespan } from '@shared/utils/timespan';

/** Columna "Inicio / Término / Duración": rango de fechas y, si el proceso terminó, su duración. */
@Component({
  selector: 'app-process-timespan',
  template: `
    <span class="timespan__range">{{ timespan().range }}</span>
    @if (timespan().duration; as duration) {
      <span class="timespan__duration">⏱ {{ duration }}</span>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      line-height: 1.35;
    }

    .timespan__range {
      white-space: nowrap;
    }

    .timespan__duration {
      color: var(--brand-gray);
      font-size: 0.75rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProcessTimespan {
  /** Inicio: fecha de creación del proceso (ISO 8601). */
  readonly start = input.required<string>();
  /** Término: fecha de fin o cancelación (ISO 8601); null si aún no termina. */
  readonly end = input.required<string | null>();

  protected readonly timespan = computed(() => describeTimespan(this.start(), this.end()));
}
