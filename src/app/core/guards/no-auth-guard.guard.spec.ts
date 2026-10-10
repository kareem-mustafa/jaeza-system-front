import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot } from '@angular/router';
import { of } from 'rxjs';

import { NoAuthGuard } from './no-auth-guard.guard';
import { AuthService } from '../services/auth.service';

describe('NoAuthGuard', () => {
  let guard: NoAuthGuard;
  let authService: jasmine.SpyObj<AuthService>;
  let router: jasmine.SpyObj<Router>;

  const route = {} as ActivatedRouteSnapshot;
  const state = { url: '/sign-in' } as RouterStateSnapshot;

  const setAuthenticated = (value: boolean): void => {
    Object.defineProperty(authService, 'isAuthenticated$', {
      value: of(value),
      configurable: true,
    });
  };

  beforeEach(() => {
    authService = jasmine.createSpyObj<AuthService>('AuthService', ['isLoggedIn']);
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);

    authService.isLoggedIn.and.returnValue(false);
    setAuthenticated(false);

    TestBed.configureTestingModule({
      providers: [
        NoAuthGuard,
        { provide: AuthService, useValue: authService },
        { provide: Router, useValue: router },
      ],
    });

    guard = TestBed.inject(NoAuthGuard);
  });

  it('is created', () => {
    expect(guard).toBeTruthy();
  });

  it('allows a guest to reach the auth pages', (done) => {
    setAuthenticated(false);

    (guard.canActivate(route, state) as any).subscribe((allowed: boolean) => {
      expect(allowed).toBeTrue();
      expect(router.navigate).not.toHaveBeenCalled();
      done();
    });
  });

  it('sends an authenticated user to the dashboard', (done) => {
    setAuthenticated(true);

    (guard.canActivate(route, state) as any).subscribe((allowed: boolean) => {
      expect(allowed).toBeFalse();
      expect(router.navigate).toHaveBeenCalledWith(['/dashboard']);
      done();
    });
  });
});
