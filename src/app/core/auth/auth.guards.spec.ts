import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, CanActivateFn, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service';
import { requireAuth, requireRoles } from './auth.guards';
import { UserRole } from './roles';

interface FakeAuth {
  ready: Promise<void>;
  hasAccessToken: boolean;
  roles: UserRole[];
  loginResult: boolean;
  login: ReturnType<typeof vi.fn>;
  hasAnyRole: (roles: UserRole[]) => boolean;
}

let auth: FakeAuth;

function setup(state: Partial<Pick<FakeAuth, 'hasAccessToken' | 'roles' | 'loginResult'>>) {
  auth = {
    ready: Promise.resolve(),
    hasAccessToken: false,
    roles: [],
    loginResult: false,
    ...state,
    login: vi.fn(() => of(auth.loginResult)),
    hasAnyRole: (roles: UserRole[]) => roles.some((r) => auth.roles.includes(r)),
  };
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: AuthService, useValue: auth }],
  });
}

async function run(guard: CanActivateFn): Promise<boolean | UrlTree> {
  const result = await TestBed.runInInjectionContext(() =>
    guard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
  );
  return result as boolean | UrlTree;
}

const toHome = (result: boolean | UrlTree) =>
  result instanceof UrlTree && TestBed.inject(Router).serializeUrl(result) === '/';

describe('requireAuth', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('deja pasar a quien ya tiene sesión sin volver a pedir login', async () => {
    setup({ hasAccessToken: true });
    expect(await run(requireAuth())).toBe(true);
    expect(auth.login).not.toHaveBeenCalled();
  });

  it('pide login y deja pasar si se autentica', async () => {
    setup({ hasAccessToken: false, loginResult: true });
    expect(await run(requireAuth())).toBe(true);
    expect(auth.login).toHaveBeenCalledTimes(1);
  });

  it('manda al inicio si el login no se completa', async () => {
    setup({ hasAccessToken: false, loginResult: false });
    expect(toHome(await run(requireAuth()))).toBe(true);
  });
});

describe('requireRoles', () => {
  it('deja pasar al dueño a las rutas de dueño', async () => {
    setup({ hasAccessToken: true, roles: ['ry_owner'] });
    expect(await run(requireRoles(['ry_owner']))).toBe(true);
  });

  it('bloquea a un cliente en una ruta de dueño y lo manda al inicio', async () => {
    setup({ hasAccessToken: true, roles: ['ry_client'] });
    expect(toHome(await run(requireRoles(['ry_owner'])))).toBe(true);
  });

  it('acepta cualquiera de los roles permitidos', async () => {
    setup({ hasAccessToken: true, roles: ['ry_professional'] });
    expect(await run(requireRoles(['ry_owner', 'ry_professional']))).toBe(true);
  });

  it('tras el login revisa el rol antes de dejar pasar', async () => {
    setup({ hasAccessToken: false, loginResult: true, roles: ['ry_client'] });
    expect(toHome(await run(requireRoles(['ry_admin'])))).toBe(true);
    expect(auth.login).toHaveBeenCalledTimes(1);
  });

  it('manda al inicio si el login falla', async () => {
    setup({ hasAccessToken: false, loginResult: false, roles: ['ry_owner'] });
    expect(toHome(await run(requireRoles(['ry_owner'])))).toBe(true);
  });
});
