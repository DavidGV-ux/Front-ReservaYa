import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { firstValueFrom, map } from 'rxjs';
import { AuthService } from './auth.service';
import { UserRole } from './roles';

// inject() solo funciona antes del primer await: después ya no hay contexto de inyección
// (NG0203). Por eso el Router se obtiene al inicio de cada guard.

export function requireAuth(): CanActivateFn {
  return async () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    await auth.ready;
    if (auth.hasAccessToken) {
      return true;
    }
    return firstValueFrom(auth.login().pipe(map((authenticated) => {
      if (authenticated) {
        return true as boolean | UrlTree;
      }
      return router.createUrlTree(['/']);
    })));
  };
}

export function requireRoles(roles: UserRole[]): CanActivateFn {
  return async () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    await auth.ready;
    if (auth.hasAccessToken) {
      return auth.hasAnyRole(roles) ? true : router.createUrlTree(['/']);
    }
    return firstValueFrom(auth.login().pipe(map((authenticated) => {
      if (!authenticated) {
        return router.createUrlTree(['/']);
      }
      return auth.hasAnyRole(roles) ? true : router.createUrlTree(['/']);
    })));
  };
}

export function hasRole(role: UserRole): boolean {
  return inject(AuthService).hasRole(role);
}
