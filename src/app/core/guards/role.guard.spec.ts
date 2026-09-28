import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot } from '@angular/router';

import { RoleGuard } from './role.guard';
import { AuthService } from '../services/auth.service';
import { User } from '../models/auth';

const buildUser = (role: User['role']): User => ({ role } as User);

describe('RoleGuard', () => {
  let guard: RoleGuard;
  let authService: jasmine.SpyObj<AuthService>;
  let router: jasmine.SpyObj<Router>;

  const route = { data: {} } as unknown as ActivatedRouteSnapshot;
  const state = { url: '/admin/dashboard' } as RouterStateSnapshot;

  const routeWithRoles = (roles: string[]): ActivatedRouteSnapshot =>
    ({ data: { roles } } as unknown as ActivatedRouteSnapshot);

  beforeEach(() => {
    authService = jasmine.createSpyObj<AuthService>('AuthService', ['getCurrentUser']);
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);

    TestBed.configureTestingModule({
      providers: [
        RoleGuard,
        { provide: AuthService, useValue: authService },
        { provide: Router, useValue: router },
      ],
    });

    guard = TestBed.inject(RoleGuard);
  });

  it('is created', () => {
    expect(guard).toBeTruthy();
  });

  it('redirects to sign-in when there is no signed-in user', () => {
    authService.getCurrentUser.and.returnValue(null);

    expect(guard.canActivate(route, state)).toBeFalse();
    expect(router.navigate).toHaveBeenCalledWith(['/sign-in'], {
      queryParams: { returnUrl: state.url },
    });
  });

  it('allows access when the route declares no roles', () => {
    authService.getCurrentUser.and.returnValue(buildUser('applicant'));

    expect(guard.canActivate(route, state)).toBeTrue();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('allows access when the user role is allowed', () => {
    authService.getCurrentUser.and.returnValue(buildUser('admin'));

    expect(guard.canActivate(routeWithRoles(['admin', 'judge']), state)).toBeTrue();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('redirects to the role home when the user role is not allowed', () => {
    authService.getCurrentUser.and.returnValue(buildUser('judge'));

    expect(guard.canActivate(routeWithRoles(['admin']), state)).toBeFalse();
    expect(router.navigate).toHaveBeenCalledWith(['/judge/dashboard']);
  });
});
