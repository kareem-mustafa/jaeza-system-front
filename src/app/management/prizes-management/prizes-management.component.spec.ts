import { of as observableOf, throwError } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';

import { PrizesManagementComponent } from './prizes-management.component';
import { PrizeService } from '../../core/services/prize.service';
import { PRIZE_TITLES } from '../../core/models/prize';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { loadFormRules } from '../../core/services/form-rules.test-helpers';
import { ErrorSummaryComponent } from '../../shared/ui/error-summary/error-summary.component';
import { FieldErrorsComponent } from '../../shared/ui/field-errors/field-errors.component';

describe('PrizesManagementComponent', () => {
  let component: PrizesManagementComponent;

  const prizeServiceStub = {
    getPrizes: () => observableOf({ data: [] }),
    addPrize: () => observableOf({ message: 'تمت الإضافة' }),
    updatePrize: () => observableOf({ message: 'تم التعديل' }),
    deletePrize: () => observableOf({ message: 'تم الحذف' }),
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [PrizesManagementComponent, ErrorSummaryComponent, FieldErrorsComponent],
      imports: [ReactiveFormsModule, HttpClientTestingModule],
      providers: [{ provide: PrizeService, useValue: prizeServiceStub }],
    })
      .overrideComponent(PrizesManagementComponent, {
        set: { template: '', styles: [] },
      })
      .compileComponents();

    await loadFormRules();
    const fixture = TestBed.createComponent(PrizesManagementComponent);
    component = fixture.componentInstance;
    component.ngOnInit();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('عرض أخطاء الـbackend على الحقول', () => {
    it('بيعرض خطأ الـbackend تحت الحقل', () => {
      component.serverErrors.apply({
        error: {
          message: 'بيانات غير صالحة',
          errorsByField: { title: 'اسم الجائزة دي موجودة بالفعل' },
        },
      });

      expect(component.fieldError('title')).toBe('اسم الجائزة دي موجودة بالفعل');
      expect(component.fieldError('title')).toBeTruthy();
    });

    it('بيسيب الـbanner فاضي لما الخطأ كله على الحقل', () => {
      const banner = component.serverErrors.apply({
        errors: ['[title]: اسم الجائزة مطلوب'],
      });

      expect(banner).toBe('');
      expect(component.fieldError('title')).toBe('اسم الجائزة مطلوب');
    });

    it('خطأ الـbackend يتقدم على خطأ الـclient', () => {
      component.serverErrors.apply({ errorsByField: { title: 'رسالة من الباك' } });
      component.prizeForm.get('title')?.markAsTouched();

      expect(component.fieldError('title')).toBe('رسالة من الباك');
    });

    it('بيستخدم خطأ الـclient لو البackend مدافيش', () => {
      component.prizeForm.get('title')?.markAsTouched();

      expect(component.fieldError('title')).toBe('اسم الجائزة مطلوب');
    });
  });

  describe('مسح الخطأ عند التعديل', () => {
    it('onFieldInput بيمسح الخطأ', () => {
      component.serverErrors.apply({ errorsByField: { title: 'خطأ' } });

      component.onFieldInput('title');

      expect(component.fieldError('title')).toBe('');
    });
  });

  describe('حفظ الجائزة', () => {
    it('بيحط أخطاء الحقول في الحالة', () => {
      spyOn(prizeServiceStub, 'addPrize').and.returnValue(
        throwError(() => ({
          status: 400,
          error: {
            success: false,
            message: 'بيانات غير صالحة',
            errorsByField: { title: 'الجائزة دي مضافة بالفعل' },
            global: [],
          },
        }))
      );

      component.openAddModal();
      component.prizeForm.setValue({ title: PRIZE_TITLES[0] });

      component.savePrize();

      expect(component.fieldError('title')).toBe('الجائزة دي مضافة بالفعل');
      expect(component.modalErrorMessage).toBe('');
    });

    it('بيحط الرسالة العامة في الـbanner', () => {
      spyOn(prizeServiceStub, 'addPrize').and.returnValue(
        throwError(() => ({
          status: 403,
          error: { success: false, message: 'مش مسموحلك تضيف جوائز' },
        }))
      );

      component.openAddModal();
      component.prizeForm.setValue({ title: PRIZE_TITLES[0] });

      component.savePrize();

      expect(component.modalErrorMessage).toBe('مش مسموحلك تضيف جوائز');
    });

    it('بيمنع الحفظ لو الحقل فاضي', () => {
      component.openAddModal();

      component.savePrize();

      expect(component.isSaving).toBe(false);
      expect(component.prizeForm.get('title')?.touched).toBe(true);
    });
  });

  describe('المودال', () => {
    it('openAddModal بيمسح الأخطاء السابقة', () => {
      component.serverErrors.apply({ errorsByField: { title: 'خطأ قديم' } });

      component.openAddModal();

      expect(component.fieldError('title')).toBe('');
    });

    it('openEditModal بيمسح الأخطاء السابقة', () => {
      component.serverErrors.apply({ errorsByField: { title: 'خطأ قديم' } });

      component.openEditModal({ _id: 'p1', title: PRIZE_TITLES[0] } as any);

      expect(component.fieldError('title')).toBe('');
    });

    it('closeModal بيمسح الأخطاء', () => {
      component.serverErrors.apply({ errorsByField: { title: 'خطأ' } });

      component.closeModal();

      expect(component.fieldError('title')).toBe('');
    });
  });

  describe('حذف الجائزة', () => {
    it('بيحط الرسالة في banner الحذف', () => {
      spyOn(prizeServiceStub, 'deletePrize').and.returnValue(
        throwError(() => ({
          status: 400,
          error: { success: false, message: 'مش قادر تحذف الجائزة دي' },
        }))
      );

      component.confirmDelete({ _id: 'p1' } as any);
      component.deletePrize();

      expect(component.modalDeleteError).toBe('مش قادر تحذف الجائزة دي');
    });
  });
});