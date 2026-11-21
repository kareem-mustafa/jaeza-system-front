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

  // `updateTabCounts` تقرأ من `stats.usersByRole.admins` داخل `map` من دون
  // guard، فلا بد أن يرجّع الـstub الشكل الكامل وإلا وقع الـtest runner.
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

    it('يوزّع أخطاء الـbackend على الحقول الصحيحة', () => {
      createApplicantReturn = backendFieldError({
        email: 'هذا البريد مستخدم بالفعل',
      });

      component.saveUser();

      expect(component.fieldError('email')).toBe('هذا البريد مستخدم بالفعل');
    });

    it('لا يضع أي رسالة في الـbanner عندما يذهب كل الخطأ إلى الحقول', () => {
      createApplicantReturn = backendFieldError({ email: 'البريد مطلوب' });

      component.saveUser();

      expect(component.modalErrorMessage).toBe('');
    });

    it('يُخرج رسالة الـgeneral في الـbanner مع أخطاء الحقول', () => {
      createApplicantReturn = backendFieldError({ email: 'البريد مطلوب' }, 'قاعدة البيانات غير متاحة');

      component.saveUser();

      expect(component.modalErrorMessage).toBe('قاعدة البيانات غير متاحة');
    });

    it('المطابقة غير حساسة لحالة الأحرف (NID مقابل nid)', () => {
      createApplicantReturn = backendFieldError({ nid: 'الرقم القومي غير صحيح' });

      component.saveUser();

      expect(component.fieldError('NID')).toBe('الرقم القومي غير صحيح');
    });

    it('يمسح خطأ الحقل عندما يعدّله المستخدم', () => {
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
        error: { errorsByField: { email: 'هذا البريد محجوز' } },
      });

      expect(component.fieldError('email')).toBe('هذا البريد محجوز');
    });

    it('رسائل الـclient تظهر بعد الـtouched', () => {
      const ctrl = component.userForm.get('phoneNumber');
      ctrl!.setValue('123');
      ctrl!.markAsTouched();

      expect(component.fieldError('phoneNumber')).toContain('رقم الهاتف');
    });

    it('بريد الجامعة الخاطئ له رسالته الخاصة', () => {
      const ctrl = component.userForm.get('email');
      ctrl!.setValue('someone@gmail.com');
      ctrl!.markAsTouched();

      expect(component.fieldError('email')).toContain('svu.edu.eg');
    });



    it('isFieldInvalid يتحول إلى true مع عرض رسالة', () => {
      component.serverErrors.apply({ error: { errorsByField: { college: 'الكلية مطلوبة' } } });

      expect(component.isFieldInvalid('college')).toBe(true);
      expect(component.isFieldInvalid('department')).toBe(false);
    });
  });

  describe('تنظيف الأخطاء', () => {


    it('يمسح الأخطاء عندما يُقفل الـmodal', () => {
      component.closeModal();

      expect(component.serverErrors.hasAny).toBe(false);
    });

    it('يمسح الأخطاء عندما يُفتح الـmodal للإضافة', () => {
      component.closeModal();
      component.serverErrors.apply({ error: { errorsByField: { email: 'خطأ' } } });

      component.openCreateModal();

      expect(component.serverErrors.hasAny).toBe(false);
    });
    it('يمسح الأخطاء عندما يُفتح الـmodal للتعديل', () => {
      component.closeModal();
      component.serverErrors.apply({ error: { errorsByField: { email: 'خطأ' } } });

      component.openEditModal(testUser);

      expect(component.serverErrors.hasAny).toBe(false);
    });

    it('يمسح الأخطاء عندما يُفتح للعرض', () => {
      component.closeModal();
      component.serverErrors.apply({ error: { errorsByField: { email: 'خطأ' } } });

      component.openViewModal(testUser);

      expect(component.serverErrors.hasAny).toBe(false);
    });

    it('يمسح الأخطاء عند تبديل الدور', () => {
      component.selectRole('judge');

      expect(component.serverErrors.hasAny).toBe(false);
    });

    it('يمسح الأخطاء عند طلب تغيير الدور', () => {
      component.beginRoleChange();

      expect(component.serverErrors.hasAny).toBe(false);
    });
  });
});