import { of as observableOf, throwError } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';

import { SupervisorProfileComponent } from './supervisor-profile.component';
import { AuthService } from '../../../core/services/auth.service';
import { FirebaseMessagingService } from 'src/app/app/services/firebase-messaging.service';

describe('SupervisorProfileComponent', () => {
  let component: SupervisorProfileComponent;

  const currentUser = {
    _id: 'u1',
    fullName: 'مشرف تجريبي',
    username: 'supervisor',
    email: 'sup@svu.edu.eg',
    role: 'supervisor',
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
      declarations: [SupervisorProfileComponent],
      imports: [ReactiveFormsModule],
      providers: [
        { provide: AuthService, useValue: authServiceStub },
        { provide: FirebaseMessagingService, useValue: firebaseStub },
      ],
    })
      .overrideComponent(SupervisorProfileComponent, {
        set: { template: '', styles: [] },
      })
      .compileComponents();

    const fixture = TestBed.createComponent(SupervisorProfileComponent);
    component = fixture.componentInstance;
    component.ngOnInit();
    component.isEditing = true;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('أخطاء الحقول من الـbackend', () => {
    /** error body shaped like the new backend contract */
    const backendFieldError = (errorsByField: Record<string, string>, global?: string) =>
      throwError(() => ({ error: { errorsByField, global: global || undefined } }));

    beforeEach(() => {
      component.profileForm.patchValue({
        fullName: 'اسم',
        username: 'user',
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
      expect(component.fieldError('fullName')).toBe('الاسم مطلوب');
    });

    it('يطلع رسالة الـgeneral في الـbanner مع أخطاء الحقول', () => {
      updateUserReturn = backendFieldError({ fullName: 'الاسم مطلوب' }, 'مش قادرين نحدّث دلوقتي');

      component.save();

      expect(component.errorMessage).toBe('مش قادرين نحدّث دلوقتي');
      expect(component.fieldError('fullName')).toBe('الاسم مطلوب');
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

    it('بيمسح كل الأخطاء لما الـFormArray يعمل reset', () => {
      updateUserReturn = backendFieldError({ fullName: 'خطأ', username: 'خطأ' });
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

    it('مايعرضش خطأ قبل ما المستخدم يلمس الحقل', () => {
      expect(component.fieldError('username')).toBe('');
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
