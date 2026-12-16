import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';

/**
 * Página de error genérica. En las rutas, title/message llegan desde `data`;
 * también se puede usar directamente como componente.
 */
@Component({
  selector: 'app-error-page',
  imports: [RouterLink, MatButtonModule, MatIconModule],
  templateUrl: './error-page.html',
  styleUrl: './error-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ErrorPage {
  readonly title = input('¡Página no encontrada!');
  readonly message = input('La página que busca no existe.');
  readonly showHomeLink = input(true);
}
