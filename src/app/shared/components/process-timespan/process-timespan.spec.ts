import { TestBed } from '@angular/core/testing';

import { ProcessTimespan } from './process-timespan';

describe('ProcessTimespan', () => {
  const start = new Date(2026, 11, 15, 10, 2).toISOString();

  function render(end: string | null) {
    const fixture = TestBed.createComponent(ProcessTimespan);
    fixture.componentRef.setInput('start', start);
    fixture.componentRef.setInput('end', end);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('con término muestra el rango y la duración', () => {
    const el = render(new Date(2026, 11, 15, 10, 14).toISOString());
    expect(el.textContent).toContain('→ 10:14');
    expect(el.querySelector('.timespan__duration')?.textContent).toContain('⏱ 12 min');
  });

  it('sin término muestra solo el inicio, sin duración', () => {
    const el = render(null);
    expect(el.textContent).toContain('→ —');
    expect(el.querySelector('.timespan__duration')).toBeNull();
  });
});
