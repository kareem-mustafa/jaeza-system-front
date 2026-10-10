import { of as observableOf, throwError } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ReactiveFormsModule } from '@angular/forms';

import { ApplicantProfileComponent } from './applicant-profile.component';
import { AuthService } from '../../../core/services/auth.service';
import { FirebaseMessagingService } from 'src/app/app/services/firebase-messaging.service';

describe('ApplicantProfileComponent', () => {
  let component: ApplicantProfileComponent;

  const authServiceStub = {
    currentUser$: observableOf({
      _id: 'u1',
      fullName: 'مقدم طلب',
      email: 'student@svu.edu.eg',
      role: 'applicant',
    }),
    updateProfile: () => observableOf({ message: 'تم الحفظ' }),
  };

  const firebaseStub = {
    requestPermission: () => Promise.resolve(true),
    disableNotifications: () => Promise.resolve(true),
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ApplicantProfileComponent],
      imports: [ReactiveFormsModule],
      providers: [
        { provide: AuthService, useValue: authServiceStub },
        { provide: FirebaseMessagingService, useValue: firebaseStub },
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    })
      .overrideComponent(ApplicantProfileComponent, {
        set: { template: '', styles: [] },
      })
      .compileComponents();

    const fixture = TestBed.createComponent(ApplicantProfileComponent);
    component = fixture.componentInstance;
    component.ngOnInit();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('الإشعارات — الديزاين الموحّد', () => {
    it('بيعتبر إن المتصفح بيدعم الإشعارات', () => {
      expect(component.notificationsSupported).toBe(true);
    });

    it('بيفعّل الإشعارات لو كانت موقوفة', async () => {
      component.notificationsEnabled = false;
      const spy = spyOn(firebaseStub, 'requestPermission').and.returnValue(
        Promise.resolve(true)
      );

      await component.toggleNotifications();

      expect(spy).toHaveBeenCalled();
      expect(component.notificationsEnabled).toBe(true);
      expect(component.successMessage).toBe('تم تفعيل الإشعارات بنجاح');
    });

    it('بيعرض رسالة خطأ لو الإذن اترفض', async () => {
      component.notificationsEnabled = false;
      spyOn(firebaseStub, 'requestPermission').and.returnValue(
        Promise.resolve(false)
      );

      await component.toggleNotifications();

      expect(component.notificationsEnabled).toBe(false);
      expect(component.errorMessage).toBe(
        'لم يتم منح إذن الإشعارات. تأكد من إعدادات المتصفح.'
      );
    });

    it('بيوقّف الإشعارات لو كانت مفعّلة', async () => {
      component.notificationsEnabled = true;
      const spy = spyOn(firebaseStub, 'disableNotifications').and.returnValue(
        Promise.resolve(true)
      );

      await component.toggleNotifications();

      expect(spy).toHaveBeenCalled();
      expect(component.notificationsEnabled).toBe(false);
      expect(component.successMessage).toBe('تم إيقاف الإشعارات');
    });

    it('بيعرض رسالة خطأ لو الإيقاف فشل', async () => {
      component.notificationsEnabled = true;
      spyOn(firebaseStub, 'disableNotifications').and.returnValue(
        Promise.resolve(false)
      );

      await component.toggleNotifications();

      expect(component.notificationsEnabled).toBe(true);
      expect(component.errorMessage).toBe('حدث خطأ أثناء إيقاف الإشعارات');
    });

    it('بيتجاهل الضغطة التانية وهو شغال', async () => {
      component.notificationsEnabled = false;
      component.isTogglingNotifications = true;
      const spy = spyOn(firebaseStub, 'requestPermission');

      await component.toggleNotifications();

      expect(spy).not.toHaveBeenCalled();
    });

    it('بيبيّن رسالة آيفون بدل طلب الإذن لو مش متثبّت', async () => {
      component.notificationsEnabled = false;
      component.isIOS = true;
      component.isStandalone = false;
      const spy = spyOn(firebaseStub, 'requestPermission');

      await component.toggleNotifications();

      expect(component.showIOSInstallGuide).toBe(true);
      expect(spy).not.toHaveBeenCalled();
    });

    it('دismissIOSGuide بيقفل الرسالة', () => {
      component.showIOSInstallGuide = true;

      component.dismissIOSGuide();

      expect(component.showIOSInstallGuide).toBe(false);
    });

    it('بيرجّع الـspinner للحالة الأصلية بعد العملية', async () => {
      component.notificationsEnabled = false;

      await component.toggleNotifications();

      expect(component.isTogglingNotifications).toBe(false);
    });
  });
});
