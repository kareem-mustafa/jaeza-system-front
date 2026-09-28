import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { GuestGuard } from './guest-guard.guard';
import { AuthService } from '../services/auth.service';
import { User } from '../models/auth';

const buildUser = (role: User['role']): User => ({ role } as User);

describe('GuestGuard', () => {
  let guard: GuestGuard;
  let authService: jasmine.SpyObj<AuthService>;
  let router: jasmine.SpyObj<Router>;

  beforeEach(() => {
    authService = jasmine.createSpyObj<AuthService>('AuthService', [
      'isLoggedIn',
      'getCurrentUser',
    ]);
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);

    TestBed.configureTestingModule({
      providers: [
        GuestGuard,
        { provide: AuthService, useValue: authService },
        { provide: Router, useValue: router },
      ],
    });

    guard = TestBed.inject(GuestGuard);
  });

  it('is created', () => {
    expect(guard).toBeTruthy();
  });

  it('allows a guest to reach the auth pages', () => {
    authService.isLoggedIn.and.returnValue(false);

    expect(guard.canActivate()).toBeTrue();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('sends a signed-in user to the home of their role', () => {
    authService.isLoggedIn.and.returnValue(true);
    authService.getCurrentUser.and.returnValue(buildUser('supervisor'));

    expect(guard.canActivate()).toBeFalse();
    expect(router.navigate).toHaveBeenCalledWith(['/supervisor/dashboard']);
  });

  it('falls back to sign-in when the stored user is missing', () => {
    authService.isLoggedIn.and.returnValue(true);
    authService.getCurrentUser.and.returnValue(null);

    expect(guard.canActivate()).toBeFalse();
    expect(router.navigate).toHaveBeenCalledWith(['/sign-in']);
  });
});
