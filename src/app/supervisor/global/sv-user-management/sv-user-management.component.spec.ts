import { of as observableOf, throwError } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';

import { SVUserManagementComponent } from './sv-user-management.component';
import { AuthService } from '../../../core/services/auth.service';

describe('SVUserManagementComponent', () => {
  let component: SVUserManagementComponent;

  const emptyPage = { users: [], total: 0, pages: 0 };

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
    createApplicant: () => createApplicantReturn,
    createJudge: () => observableOf({ message: 'تم' }),
    updateUser: () => observableOf({ message: 'تم' }),
    deleteUser: () => observableOf({ message: 'تم' }),
  };

  beforeEach(async () => {
    createApplicantReturn = observableOf({ message: 'تم الإضافة' });

    await TestBed.configureTestingModule({
      declarations: [SVUserManagementComponent],
      imports: [ReactiveFormsModule],
      providers: [{ provide: AuthService, useValue: authServiceStub }],
    })
      .overrideComponent(SVUserManagementComponent, {
        set: { template: '', styles: [] },
      })
      .compileComponents();

    const fixture = TestBed.createComponent(SVUserManagementComponent);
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
        username: 'username',
        phoneNumber: '01000000000',
        NID: '12345678901234',
        college: 'كلية',
        department: 'قسم',
        role: 'applicant',
      });
    };

    beforeEach(() => {
      component.openCreateModal();
      component.roleSelected = true;
      component.selectedRole = 'applicant';
      fillValidForm();
    });

    it('يوزّع أخطاء الـbackend على الحقول الصح', () => {
      createApplicantReturn = backendFieldError({
        email: 'البريد ده مستخدم بالفعل',
        fullName: 'الاسم موجود قبل كده',
      });

      component.saveUser();

      expect(component.fieldError('email')).toBe('البريد ده مستخدم بالفعل');
      expect(component.fieldError('fullName')).toBe('الاسم موجود قبل كده');
    });

    it('مابداخلش رسالة في الـbanner لما الخطأ كله على حقول', () => {
      createApplicantReturn = backendFieldError({ email: 'البريد مطلوب' });

      component.saveUser();

      expect(component.modalErrorMessage).toBe('');
    });

    it('يطلع رسالة الـgeneral في الـbanner مع أخطاء الحقول', () => {
      createApplicantReturn = backendFieldError({ email: 'البريد مطلوب' }, 'ما ينفعش نضيف دلوقتي');

      component.saveUser();

      expect(component.modalErrorMessage).toBe('ما ينفعش نضيف دلوقتي');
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

    it('رسائل الـclient بتظهر بعد الـtouched', () => {
      const ctrl = component.userForm.get('phoneNumber');
      ctrl!.setValue('123');
      ctrl!.markAsTouched();

      expect(component.fieldError('phoneNumber')).toContain('رقم الهاتف');
    });

    it('رسالة كلمة المرور القصيرة ليها نصها', () => {
      const ctrl = component.userForm.get('password');
      ctrl!.setValue('123');
      ctrl!.markAsTouched();

      expect(component.fieldError('password')).toContain('6 أحرف');
    });

    it('مايعرضش خطأ قبل ما المستخدم يلمس الحقل', () => {
      expect(component.fieldError('username')).toBe('');
    });

    it('isFieldInvalid بيتحول true مع رسالة معروضة', () => {
      component.serverErrors.apply({ error: { errorsByField: { college: 'الكلية مطلوبة' } } });

      expect(component.isFieldInvalid('college')).toBe(true);
      expect(component.isFieldInvalid('department')).toBe(false);
    });
  });

  describe('تنظيف الأخطاء', () => {
    beforeEach(() => {
      component.serverErrors.apply({
        error: { errorsByField: { email: 'خطأ', username: 'خطأ' } },
      });
    });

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

    it('بيمسح الأخطاء لما يتفتح للعرض', () => {
      component.closeModal();
      component.serverErrors.apply({ error: { errorsByField: { email: 'خطأ' } } });

      component.openViewModal({
        _id: 'u1', username: 'x', email: 'x@svu.edu.eg', role: 'applicant',
      } as any);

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
