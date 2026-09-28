import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot } from '@angular/router';
import { of } from 'rxjs';

import { AdminGuard } from './admin.guard';
import { AuthService } from '../services/auth.service';

describe('AdminGuard', () => {
  let guard: AdminGuard;
  let authService: jasmine.SpyObj<AuthService>;
  let router: jasmine.SpyObj<Router>;

  const route = {} as ActivatedRouteSnapshot;
  const state = { url: '/admin/users' } as RouterStateSnapshot;

  beforeEach(() => {
    authService = jasmine.createSpyObj<AuthService>('AuthService', ['isAdmin']);
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);

    setAuthenticated(false);

    TestBed.configureTestingModule({
      providers: [
        AdminGuard,
        { provide: AuthService, useValue: authService },
        { provide: Router, useValue: router },
      ],
    });

    guard = TestBed.inject(AdminGuard);
  });

  const setAuthenticated = (value: boolean): void => {
    Object.defineProperty(authService, 'isAuthenticated$', {
      value: of(value),
      configurable: true,
    });
  };

  it('is created', () => {
    expect(guard).toBeTruthy();
  });

  it('redirects a guest to sign-in', (done) => {
    setAuthenticated(false);

    (guard.canActivate(route, state) as any).subscribe((allowed: boolean) => {
      expect(allowed).toBeFalse();
      expect(router.navigate).toHaveBeenCalledWith(['/signin']);
      done();
    });
  });

  it('allows an authenticated admin', (done) => {
    setAuthenticated(true);
    authService.isAdmin.and.returnValue(true);

    (guard.canActivate(route, state) as any).subscribe((allowed: boolean) => {
      expect(allowed).toBeTrue();
      expect(router.navigate).not.toHaveBeenCalled();
      done();
    });
  });

  it('sends an authenticated non-admin to the dashboard', (done) => {
    setAuthenticated(true);
    authService.isAdmin.and.returnValue(false);

    (guard.canActivate(route, state) as any).subscribe((allowed: boolean) => {
      expect(allowed).toBeFalse();
      expect(router.navigate).toHaveBeenCalledWith(['/dashboard']);
      done();
    });
  });
});
