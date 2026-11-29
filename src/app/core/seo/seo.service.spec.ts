import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../config/environment';
import { SeoService } from './seo.service';

describe('SeoService', () => {
  let doc: Document;
  let seo: SeoService;
  const originalProduction = environment.production;

  const meta = (selector: string) => doc.head.querySelector(selector)?.getAttribute('content');
  const canonical = () => doc.head.querySelector('link[rel="canonical"]')?.getAttribute('href');

  beforeEach(() => {
    environment.production = false;
    TestBed.configureTestingModule({});
    doc = TestBed.inject(DOCUMENT);
    doc.head.querySelectorAll('link[rel="canonical"], meta[name="description"], meta[property^="og:"]').forEach((e) => e.remove());
    seo = TestBed.inject(SeoService);
  });

  afterEach(() => {
    environment.production = originalProduction;
  });

  it('pone título, descripción y Open Graph', () => {
    seo.setPageMeta({ title: 'Barbería Sur · Reserva', description: 'Cortes y barba en Sogamoso', type: 'website' });
    expect(doc.title).toBe('Barbería Sur · Reserva');
    expect(meta('meta[name="description"]')).toBe('Cortes y barba en Sogamoso');
    expect(meta('meta[property="og:title"]')).toBe('Barbería Sur · Reserva');
    expect(meta('meta[property="og:type"]')).toBe('website');
  });

  it('agrega una sola URL canónica sin query y la reutiliza', () => {
    seo.setPageMeta({ title: 'A' });
    seo.setPageMeta({ title: 'B' });
    const links = doc.head.querySelectorAll('link[rel="canonical"]');
    expect(links).toHaveLength(1);
    const href = canonical() ?? '';
    expect(href.startsWith(doc.location.origin)).toBe(true);
    expect(href).not.toContain('?');
    expect(meta('meta[property="og:url"]')).toBe(href);
  });

  it('en producción usa el dominio público y no el host interno', () => {
    environment.production = true;
    seo.setPageMeta({ title: 'Inicio' });
    const expected = new URL(environment.keycloak.postLogoutRedirectUri).origin;
    expect(canonical()?.startsWith(expected)).toBe(true);
  });
});
