import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot } from '@angular/router';

import { CompleteRegistrationGuard } from './complete-registration-guard.guard';
import { AuthService } from '../services/auth.service';

describe('CompleteRegistrationGuard', () => {
  let guard: CompleteRegistrationGuard;
  let authService: jasmine.SpyObj<AuthService>;
  let router: jasmine.SpyObj<Router>;

  const route = {} as ActivatedRouteSnapshot;
  const state = { url: '/complete-registration' } as RouterStateSnapshot;

  beforeEach(() => {
    authService = jasmine.createSpyObj<AuthService>('AuthService', ['getCurrentUser']);
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);

    sessionStorage.removeItem('temp_userId');

    TestBed.configureTestingModule({
      providers: [
        CompleteRegistrationGuard,
        { provide: AuthService, useValue: authService },
        { provide: Router, useValue: router },
      ],
    });

    guard = TestBed.inject(CompleteRegistrationGuard);
  });

  afterEach(() => sessionStorage.removeItem('temp_userId'));

  it('is created', () => {
    expect(guard).toBeTruthy();
  });

  it('allows a signed-in user', () => {
    authService.getCurrentUser.and.returnValue({ id: 1 } as any);

    expect(guard.canActivate(route, state)).toBeTrue();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('allows a user still finishing registration', () => {
    authService.getCurrentUser.and.returnValue(null);
    sessionStorage.setItem('temp_userId', '77');

    expect(guard.canActivate(route, state)).toBeTrue();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('redirects when there is no user and no pending registration', () => {
    authService.getCurrentUser.and.returnValue(null);

    expect(guard.canActivate(route, state)).toBeFalse();
    expect(router.navigate).toHaveBeenCalledWith(['/signup']);
  });
});
