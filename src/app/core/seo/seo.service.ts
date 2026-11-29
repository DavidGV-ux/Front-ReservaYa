import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { environment } from '../config/environment';

export interface SeoMeta {
  title?: string;
  description?: string;
  image?: string;
  type?: string;
}

@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly doc = inject(DOCUMENT);

  setPageMeta(meta: SeoMeta): void {
    if (meta.title) {
      this.title.setTitle(meta.title);
      this.meta.updateTag({ property: 'og:title', content: meta.title });
    }
    if (meta.description) {
      this.meta.updateTag({ name: 'description', content: meta.description });
      this.meta.updateTag({ property: 'og:description', content: meta.description });
    }
    if (meta.image) {
      this.meta.updateTag({ property: 'og:image', content: meta.image });
    }
    if (meta.type) {
      this.meta.updateTag({ property: 'og:type', content: meta.type });
    }
    this.setCanonical();
  }

  /**
   * URL canónica de la página actual, sin query ni fragmento, para que los buscadores no
   * indexen variantes como ?servicio=… como páginas distintas. En SSR la ubicación del
   * documento es la URL de la petición, así que el enlace sale en el HTML sin JavaScript.
   */
  private setCanonical(): void {
    const location = this.doc.location;
    const origin = this.siteOrigin(location?.origin);
    if (!origin || origin === 'null') return;
    const url = `${origin}${location.pathname || '/'}`;
    let link = this.doc.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = this.doc.createElement('link');
      link.setAttribute('rel', 'canonical');
      this.doc.head.appendChild(link);
    }
    link.setAttribute('href', url);
    this.meta.updateTag({ property: 'og:url', content: url });
  }

  /**
   * En producción el SSR corre en una Lambda detrás de CloudFront y el Host que recibe no es
   * el dominio público; se usa el origen público configurado para la app.
   */
  private siteOrigin(requestOrigin: string | undefined): string | undefined {
    if (!environment.production) return requestOrigin;
    try {
      return new URL(environment.keycloak.postLogoutRedirectUri).origin;
    } catch {
      return requestOrigin;
    }
  }
}
