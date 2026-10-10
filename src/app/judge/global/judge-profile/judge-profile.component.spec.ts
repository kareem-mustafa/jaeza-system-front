import { of as observableOf, throwError } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ReactiveFormsModule } from '@angular/forms';

import { JudgeProfileComponent } from './judge-profile.component';
import { AuthService } from '../../../core/services/auth.service';
import { FirebaseMessagingService } from 'src/app/app/services/firebase-messaging.service';

describe('JudgeProfileComponent', () => {
  let component: JudgeProfileComponent;

  const currentUser = {
    _id: 'u1',
    fullName: 'محكم تجريبي',
    email: 'judge@svu.edu.eg',
    role: 'judge',
  };

  let updateUserReturn = observableOf({ message: 'تم الحفظ' });

  const authServiceStub = {
    currentUser$: observableOf(currentUser),
    updateUser: () => updateUserReturn,
  };

  const firebaseStub = {
    requestPermission: () => Promise.resolve(true),
    disableNotifications: () => Promise.resolve(true),
  };

  beforeEach(async () => {
    updateUserReturn = observableOf({ message: 'تم الحفظ' });

    await TestBed.configureTestingModule({
      declarations: [JudgeProfileComponent],
      imports: [ReactiveFormsModule],
      providers: [
        { provide: AuthService, useValue: authServiceStub },
        { provide: FirebaseMessagingService, useValue: firebaseStub },
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    })
      .overrideComponent(JudgeProfileComponent, {
        set: { template: '', styles: [] },
      })
      .compileComponents();

    const fixture = TestBed.createComponent(JudgeProfileComponent);
    component = fixture.componentInstance;
    component.ngOnInit();
    component.isEditing = true;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('أخطاء الحقول من الـbackend', () => {
    const backendFieldError = (errorsByField: Record<string, string>, global?: string) =>
      throwError(() => ({ error: { errorsByField, global: global || undefined } }));

    beforeEach(() => {
      component.profileForm.patchValue({
        fullName: 'اسم',
        phoneNumber: '01000000000',
        NID: '12345678901234',
        password: 'secret123',
        confirmPassword: 'secret123',
      });
    });

    it('يوزّع أخطاء الـbackend على الحقول الصح', () => {
      updateUserReturn = backendFieldError({
        fullName: 'الاسم مستخدم بالفعل',
        phoneNumber: 'رقم الهاتف مسجل لحساب تاني',
      });

      component.save();

      expect(component.fieldError('fullName')).toBe('الاسم مستخدم بالفعل');
      expect(component.fieldError('phoneNumber')).toBe('رقم الهاتف مسجل لحساب تاني');
    });

    it('مابداخلش رسالة في الـbanner لما الخطأ كله على حقول', () => {
      updateUserReturn = backendFieldError({ fullName: 'الاسم مطلوب' });

      component.save();

      expect(component.errorMessage).toBe('');
    });

    it('يطلع رسالة الـgeneral في الـbanner مع أخطاء الحقول', () => {
      updateUserReturn = backendFieldError({ fullName: 'الاسم مطلوب' }, 'مش قادرين نحدّث دلوقتي');

      component.save();

      expect(component.errorMessage).toBe('مش قادرين نحدّث دلوقتي');
    });

    it('المطابقة مش حساسة لحالة الأحرف (NID مقابل nid)', () => {
      updateUserReturn = backendFieldError({ nid: 'الرقم القومي غير صحيح' });

      component.save();

      expect(component.fieldError('NID')).toBe('الرقم القومي غير صحيح');
    });

    it('يمسح خطأ الحقل لما المستخدم يعدّله', () => {
      updateUserReturn = backendFieldError({ fullName: 'الاسم مستخدم بالفعل' });
      component.save();
      expect(component.fieldError('fullName')).toBe('الاسم مستخدم بالفعل');

      component.onFieldInput('fullName');

      expect(component.fieldError('fullName')).toBe('');
    });

    it('خطأ الـbackend يغلب خطأ الـclient', () => {
      const control = component.profileForm.get('phoneNumber');
      control!.setValue('abc');
      control!.markAsTouched();
      expect(component.fieldError('phoneNumber')).toContain('رقم الهاتف');

      // السيرفر رجّع خطأ على نفس الحقل — لازم هو اللي يظهر
      component.errorMessage = component.serverErrors.apply({
        error: { errorsByField: { phoneNumber: 'الرقم مش متاح' } },
      });

      expect(component.fieldError('phoneNumber')).toBe('الرقم مش متاح');
    });

    it('بيمسح كل الأخطاء لما المستخدم يلغي التعديل', () => {
      updateUserReturn = backendFieldError({ fullName: 'خطأ' });
      component.save();
      expect(component.serverErrors.hasAny).toBe(true);

      component.cancelEdit();

      expect(component.serverErrors.hasAny).toBe(false);
    });

    it('أخطاء الـclient بتظهر بعد الـtouched من غير رد سيرفر', () => {
      const control = component.profileForm.get('fullName');
      control!.setValue('ab');
      control!.markAsTouched();

      expect(component.fieldError('fullName')).toContain('الحد الأدنى');
    });

    it('رسالة الـfallback بتظهر لو السيرفر رجّع حاجة غامضة', () => {
      updateUserReturn = throwError(() => new Error('boom'));

      component.save();

      expect(component.errorMessage).toBeTruthy();
    });
  });

  describe('الإشعارات', () => {
    it('بيعتبر إن المتصفح بيدعم الإشعارات', () => {
      expect(component.notificationsSupported).toBe(true);
    });

    it('بيبدّل حالة الإشعارات', async () => {
      component.notificationsEnabled = false;

      await component.toggleNotifications();

      expect(component.notificationsEnabled).toBe(true);
    });
  });
});
