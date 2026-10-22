import { of as observableOf, throwError } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ReactiveFormsModule } from '@angular/forms';

import { UsersManagementComponent } from './users-management.component';
import { AuthService } from '../../core/services/auth.service';
import { NotificationService } from '../../core/services/notification.service';
import { User } from '../../core/models/auth';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { ActivatedRoute } from '@angular/router';
import { loadFormRules } from '../../core/services/form-rules.test-helpers';
import { ErrorSummaryComponent } from '../../shared/ui/error-summary/error-summary.component';
import { FieldErrorsComponent } from '../../shared/ui/field-errors/field-errors.component';

describe('UsersManagementComponent', () => {
  let component: UsersManagementComponent;

  const emptyPage = { users: [], total: 0, pages: 0 };

  const testUser: User = {
    id: 'u1',
    email: 'user@svu.edu.eg',
    fullName: 'مستخدم تجريبي',
    phoneNumber: '01000000000',
    role: 'applicant',
    NID: '12345678901234',
    scientificDegree: null,
    university: null,
    college: null,
    department: null,
    isActive: true,
    isVerified: true,
  };

  // `updateTabCounts` بتقرأ `stats.usersByRole.admins` جوّه `map` من غير
  // guard، فلازم الـstub يرجّع الشكل الكامل وإلا الـtest runner بيقع.
  const emptyStats = {
    data: {
      totalUsers: 0,
      usersByRole: { admins: 0, applicants: 0, judges: 0, supervisors: 0 },
      usersByStatus: { active: 0, inactive: 0 },
    },
  };

  let createApplicantReturn = observableOf({ message: 'تم الإضافة' });

  const authServiceStub = {
    getAllUsers: () => observableOf(emptyPage),
    getUserStats: () => observableOf(emptyStats),
    createAdmin: () => observableOf({ message: 'تم' }),
    createJudge: () => observableOf({ message: 'تم' }),
    createSupervisor: () => observableOf({ message: 'تم' }),
    createApplicant: () => createApplicantReturn,
    updateUser: () => observableOf({ message: 'تم' }),
    deleteUser: () => observableOf({ message: 'تم' }),
  };

  const notificationStub = {
    showSuccess: () => {},
    showError: () => {},
  };

  beforeEach(async () => {
    createApplicantReturn = observableOf({ message: 'تم الإضافة' });

    await TestBed.configureTestingModule({
      declarations: [UsersManagementComponent, ErrorSummaryComponent, FieldErrorsComponent],
      imports: [ReactiveFormsModule, HttpClientTestingModule],
      providers: [
        { provide: AuthService, useValue: authServiceStub },
        { provide: NotificationService, useValue: notificationStub },
        { provide: ActivatedRoute, useValue: { snapshot: { data: {} } } },
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    })
      .overrideComponent(UsersManagementComponent, {
        set: { template: '', styles: [] },
      })
      .compileComponents();

    await loadFormRules();
    const fixture = TestBed.createComponent(UsersManagementComponent);
    component = fixture.componentInstance;
    component.ngOnInit();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('أخطاء الحقول من الـbackend', () => {
    const backendFieldError = (errorsByField: Record<string, string>, global?: string) =>
      throwError(() => ({ error: { errorsByField, global: global || undefined } }));

    const fillValidForm = () => {
      component.userForm.patchValue({
        email: 'student@svu.edu.eg',
        password: 'secret123',
        fullName: 'اسم كامل',
        phoneNumber: '01000000000',
        NID: '12345678901234',
        university: 'uni1',
        college: 'كلية',
        department: 'قسم',
        role: 'applicant',
      });
    };

    beforeEach(async () => {
      component.openCreateModal();
      component.roleSelected = true;
      component.selectedRole = 'applicant';
      fillValidForm();
    });

    it('يوزّع أخطاء الـbackend على الحقول الصح', () => {
      createApplicantReturn = backendFieldError({
        email: 'البريد ده مستخدم بالفعل',
      });

      component.saveUser();

      expect(component.fieldError('email')).toBe('البريد ده مستخدم بالفعل');
    });

    it('مابداخلش رسالة في الـbanner لما الخطأ كله على حقول', () => {
      createApplicantReturn = backendFieldError({ email: 'البريد مطلوب' });

      component.saveUser();

      expect(component.modalErrorMessage).toBe('');
    });

    it('يطلع رسالة الـgeneral في الـbanner مع أخطاء الحقول', () => {
      createApplicantReturn = backendFieldError({ email: 'البريد مطلوب' }, 'الداتابيز مش متاحة');

      component.saveUser();

      expect(component.modalErrorMessage).toBe('الداتابيز مش متاحة');
    });

    it('المطابقة مش حساسة لحالة الأحرف (NID مقابل nid)', () => {
      createApplicantReturn = backendFieldError({ nid: 'الرقم القومي غير صحيح' });

      component.saveUser();

      expect(component.fieldError('NID')).toBe('الرقم القومي غير صحيح');
    });

    it('يمسح خطأ الحقل لما المستخدم يعدّله', () => {
      createApplicantReturn = backendFieldError({ email: 'البريد مستخدم' });
      component.saveUser();
      expect(component.fieldError('email')).toBe('البريد مستخدم');

      component.onFieldInput('email');

      expect(component.fieldError('email')).toBe('');
    });

    it('خطأ الـbackend يغلب خطأ الـclient', () => {
      const ctrl = component.userForm.get('email');
      ctrl!.setValue('not-an-email');
      ctrl!.markAsTouched();
      expect(component.fieldError('email')).toBeTruthy();

      component.modalErrorMessage = component.serverErrors.apply({
        error: { errorsByField: { email: 'البريد ده محجوز' } },
      });

      expect(component.fieldError('email')).toBe('البريد ده محجوز');
    });

    it('رسائل الـclient بتظهر بعد الـtouched', () => {
      const ctrl = component.userForm.get('phoneNumber');
      ctrl!.setValue('123');
      ctrl!.markAsTouched();

      expect(component.fieldError('phoneNumber')).toContain('رقم الهاتف');
    });

    it('بريد الجامعة الخطأ ليه رسالته الخاصة', () => {
      const ctrl = component.userForm.get('email');
      ctrl!.setValue('someone@gmail.com');
      ctrl!.markAsTouched();

      expect(component.fieldError('email')).toContain('svu.edu.eg');
    });



    it('isFieldInvalid بيتحول true مع رسالة معروضة', () => {
      component.serverErrors.apply({ error: { errorsByField: { college: 'الكلية مطلوبة' } } });

      expect(component.isFieldInvalid('college')).toBe(true);
      expect(component.isFieldInvalid('department')).toBe(false);
    });
  });

  describe('تنظيف الأخطاء', () => {


    it('بيمسح الأخطاء لما الـmodal يتقفل', () => {
      component.closeModal();

      expect(component.serverErrors.hasAny).toBe(false);
    });

    it('بيمسح الأخطاء لما الـmodal يتفتح للإضافة', () => {
      component.closeModal();
      component.serverErrors.apply({ error: { errorsByField: { email: 'خطأ' } } });

      component.openCreateModal();

      expect(component.serverErrors.hasAny).toBe(false);
    });
    it('بيمسح الأخطاء لما الـmodal يتفتح للتعديل', () => {
      component.closeModal();
      component.serverErrors.apply({ error: { errorsByField: { email: 'خطأ' } } });

      component.openEditModal(testUser);

      expect(component.serverErrors.hasAny).toBe(false);
    });

    it('بيمسح الأخطاء لما يتفتح للعرض', () => {
      component.closeModal();
      component.serverErrors.apply({ error: { errorsByField: { email: 'خطأ' } } });

      component.openViewModal(testUser);

      expect(component.serverErrors.hasAny).toBe(false);
    });

    it('بيمسح الأخطاء لما يتبدل الدور', () => {
      component.selectRole('judge');

      expect(component.serverErrors.hasAny).toBe(false);
    });

    it('بيمسح الأخطاء لما يطلب تغيير الدور', () => {
      component.changeRole();

      expect(component.serverErrors.hasAny).toBe(false);
    });
  });
});