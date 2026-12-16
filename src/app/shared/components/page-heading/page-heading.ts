import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';

import { ContextService } from '@core/services/context.service';

/** Título de página centrado, con la organización y orquestación activas debajo. */
@Component({
  selector: 'app-page-heading',
  template: `
    <header class="page-heading">
      <h1>{{ title() }}</h1>
      @if (context.hasContext()) {
        <p class="page-heading__context">
          {{ context.organization()?.name }} · {{ context.orchestration()?.name }}
        </p>
      }
    </header>
  `,
  styleUrl: './page-heading.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageHeading {
  readonly title = input.required<string>();
  protected readonly context = inject(ContextService);
}
