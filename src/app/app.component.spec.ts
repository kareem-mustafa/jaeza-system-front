import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { BehaviorSubject } from 'rxjs';

import { AppComponent } from './app.component';
import { AuthService } from './core/services/auth.service';
// import { FirebaseMessagingService } from './core/services/firebase-messaging.service'; // Firebase مُعطّل

describe('AppComponent', () => {
  let authState: BehaviorSubject<boolean>;
  let authService: jasmine.SpyObj<AuthService>;
  let component: AppComponent;

  const givenRoute = (url: string): void => {
    spyOnProperty(TestBed.inject(Router), 'url', 'get').and.returnValue(url);
  };

  beforeEach(() => {
    authState = new BehaviorSubject<boolean>(false);

    authService = jasmine.createSpyObj<AuthService>('AuthService', [
      'isLoggedIn',
    ]);
    Object.defineProperty(authService, 'isAuthenticated$', {
      value: authState.asObservable(),
      configurable: true,
    });

    // const messaging = jasmine.createSpyObj<FirebaseMessagingService>('FirebaseMessagingService', ['requestPermission']);

    TestBed.configureTestingModule({
      imports: [RouterTestingModule],
      providers: [
        { provide: AuthService, useValue: authService },
        // { provide: FirebaseMessagingService, useValue: messaging },
      ],
    });
  });

  const startAt = (url: string, isLoggedIn: boolean): AppComponent => {
    authService.isLoggedIn.and.returnValue(isLoggedIn);
    givenRoute(url);

    const fixture = TestBed.createComponent(AppComponent);
    component = fixture.componentInstance;
    component.ngOnInit();
    return component;
  };

  it('is created', () => {
    expect(startAt('/applicant/dashboard', false)).toBeTruthy();
  });

  it('shows the layout for a signed-in user on a normal page', () => {
    startAt('/applicant/dashboard', true);

    expect(component.showSidebar).toBeTrue();
    expect(component.showNavBar).toBeTrue();
    expect(component.showFooter).toBeTrue();
  });

  it('hides the layout on the auth pages', () => {
    startAt('/sign-in', true);

    expect(component.showSidebar).toBeFalse();
    expect(component.showNavBar).toBeFalse();
    expect(component.isSidebarCollapsed).toBeFalse();
    expect(component.showFooter).toBeFalse();
  });

  it('hides the footer on the team page (team section is its main content)', () => {
    startAt('/team', false);

    expect(component.showFooter).toBeFalse();
  });

  it('shows the footer for a guest on a public page', () => {
    startAt('/help', false);

    expect(component.showFooter).toBeTrue();
  });

  it('hides the layout for a guest', () => {
    startAt('/applicant/dashboard', false);

    expect(component.showSidebar).toBeFalse();
    expect(component.showNavBar).toBeFalse();
  });
});
