import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { describe, expect, it } from 'vitest';
import { CurrencySymbolPipe } from './currency-symbol.pipe';
import { DateTzPipe } from './date-tz.pipe';
import { MoneyPipe } from './money.pipe';

/** Crea la pipe dentro de un inyector con el idioma indicado. */
function pipeIn<T>(PipeClass: new () => T, lang: 'es' | 'en'): T {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [{ provide: TranslateService, useValue: { getCurrentLang: () => lang } }],
  });
  return TestBed.runInInjectionContext(() => new PipeClass());
}

// Intl usa espacios no separables entre el símbolo y la cifra; se normalizan para comparar.
const plain = (s: string) => s.replace(/[  ]/g, ' ');

describe('MoneyPipe', () => {
  it('muestra una raya cuando no hay valor', () => {
    const pipe = pipeIn(MoneyPipe, 'es');
    expect(pipe.transform(null)).toBe('—');
    expect(pipe.transform(undefined)).toBe('—');
  });

  it('formatea pesos colombianos en español sin decimales', () => {
    const pipe = pipeIn(MoneyPipe, 'es');
    expect(plain(pipe.transform(150000, 'COP'))).toBe('$ 150.000');
    expect(plain(pipe.transform(1500.6, 'COP'))).toBe('$ 1.501');
  });

  it('formatea con separadores en inglés', () => {
    const pipe = pipeIn(MoneyPipe, 'en');
    expect(plain(pipe.transform(150000, 'COP'))).toBe('COP 150,000');
    expect(plain(pipe.transform(20, 'USD'))).toBe('$20');
  });

  it('usa COP cuando la moneda llega nula', () => {
    const pipe = pipeIn(MoneyPipe, 'es');
    expect(plain(pipe.transform(5000, null))).toBe('$ 5.000');
  });

  it('formatea el cero en lugar de ocultarlo', () => {
    expect(plain(pipeIn(MoneyPipe, 'es').transform(0, 'COP'))).toBe('$ 0');
  });
});

describe('CurrencySymbolPipe', () => {
  it('devuelve el símbolo local del peso en español', () => {
    expect(pipeIn(CurrencySymbolPipe, 'es').transform(null, 'COP')).toBe('$');
  });

  it('devuelve el código cuando el idioma no tiene símbolo propio', () => {
    expect(pipeIn(CurrencySymbolPipe, 'en').transform(null, 'COP')).toBe('COP');
  });

  it('devuelve el símbolo del dólar en inglés', () => {
    expect(pipeIn(CurrencySymbolPipe, 'en').transform(null, 'USD')).toBe('$');
  });
});

describe('DateTzPipe', () => {
  const instant = '2026-11-29T03:30:00Z'; // 28 nov 22:30 en Bogotá, 29 nov en UTC

  it('devuelve vacío sin fecha', () => {
    const pipe = pipeIn(DateTzPipe, 'es');
    expect(pipe.transform(null)).toBe('');
    expect(pipe.transform(undefined)).toBe('');
  });

  it('respeta la zona horaria del negocio', () => {
    const pipe = pipeIn(DateTzPipe, 'en');
    expect(pipe.transform(instant, { timeZone: 'America/Bogota', dateStyle: 'medium' })).toBe('Nov 28, 2026');
    expect(pipe.transform(instant, { timeZone: 'UTC', dateStyle: 'medium' })).toBe('Nov 29, 2026');
  });

  it('formatea en español según el idioma activo', () => {
    const pipe = pipeIn(DateTzPipe, 'es');
    expect(pipe.transform(instant, { timeZone: 'America/Bogota', dateStyle: 'long' })).toBe('28 de noviembre de 2026');
  });

  it('incluye la hora cuando se pide timeStyle', () => {
    const pipe = pipeIn(DateTzPipe, 'en');
    const text = plain(pipe.transform(instant, { timeZone: 'America/Bogota', dateStyle: 'medium', timeStyle: 'short' }));
    expect(text).toBe('Nov 28, 2026, 10:30 PM');
  });

  it('acepta objetos Date', () => {
    const pipe = pipeIn(DateTzPipe, 'en');
    expect(pipe.transform(new Date(instant), { timeZone: 'UTC' })).toBe('Nov 29, 2026');
  });
});
