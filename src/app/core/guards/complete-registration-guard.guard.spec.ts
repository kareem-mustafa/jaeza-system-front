import { TestBed } from '@angular/core/testing';
import { CanActivateFn } from '@angular/router';

import { completeRegistrationGuardGuard } from './complete-registration-guard.guard';

describe('completeRegistrationGuardGuard', () => {
  const executeGuard: CanActivateFn = (...guardParameters) => 
      TestBed.runInInjectionContext(() => completeRegistrationGuardGuard(...guardParameters));

  beforeEach(() => {
    TestBed.configureTestingModule({});
  });

  it('should be created', () => {
    expect(executeGuard).toBeTruthy();
  });
});
