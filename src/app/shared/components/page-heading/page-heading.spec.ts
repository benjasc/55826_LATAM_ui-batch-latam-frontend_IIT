import { TestBed } from '@angular/core/testing';

import { ContextService } from '@core/services/context.service';
import { PageHeading } from './page-heading';

describe('PageHeading', () => {
  function render() {
    const fixture = TestBed.createComponent(PageHeading);
    fixture.componentRef.setInput('title', 'Procesos Actuales');
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('muestra el título', () => {
    const { el } = render();
    expect(el.querySelector('h1')?.textContent?.trim()).toBe('Procesos Actuales');
  });

  it('muestra organización · orquestación cuando hay contexto', () => {
    TestBed.inject(ContextService).setContext({ name: 'ORG', orchestrations: [{ name: 'm' }] }, { name: 'm' });
    const { el } = render();
    expect(el.querySelector('.page-heading__context')?.textContent).toContain('ORG · m');
  });

  it('no muestra la línea de contexto sin contexto', () => {
    const { el } = render();
    expect(el.querySelector('.page-heading__context')).toBeNull();
  });
});
