import { TestBed } from '@angular/core/testing';

import { StatusBadge } from './status-badge';

describe('StatusBadge', () => {
  function render(status: string, label: string) {
    const fixture = TestBed.createComponent(StatusBadge);
    fixture.componentRef.setInput('status', status);
    fixture.componentRef.setInput('label', label);
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('span') as HTMLSpanElement;
  }

  it('muestra el texto del API y el color según el código', () => {
    const pending = render('001', 'PENDIENTE');
    expect(pending.querySelector('.badge__label')?.textContent?.trim()).toBe('PENDIENTE');
    expect(pending.classList).toContain('badge--pending');

    expect(render('004', 'FINALIZADO').classList).toContain('badge--finished');
    expect(render('005', 'CANCELADO').classList).toContain('badge--cancelled');
  });

  it('un código no contemplado usa el color neutro pero muestra el texto del API', () => {
    const span = render('009', 'REPROCESANDO');
    expect(span.querySelector('.badge__label')?.textContent?.trim()).toBe('REPROCESANDO');
    expect(span.classList).toContain('badge--unknown');
  });

  it('si el API no envía el nombre, muestra "Desconocido"', () => {
    expect(render('001', '').querySelector('.badge__label')?.textContent?.trim()).toBe('Desconocido');
  });

  it('VALIDACIÓN y EJECUCIÓN se muestran en curso: punto con onda animada', () => {
    for (const code of ['002', '003']) {
      const span = render(code, 'EN CURSO');
      expect(span.classList).toContain('badge--active');
      expect(span.querySelector('.badge__dot')?.classList).not.toContain('badge__dot--hollow');
    }
  });

  it('los estados que no están en curso no se animan; PENDIENTE y desconocido llevan punto hueco', () => {
    const hollow = ['001', '004', '005', '009'].map((code) => {
      const span = render(code, 'X');
      expect(span.classList).not.toContain('badge--active');
      return span.querySelector('.badge__dot')?.classList.contains('badge__dot--hollow');
    });
    expect(hollow).toEqual([true, false, false, true]);
  });
});
