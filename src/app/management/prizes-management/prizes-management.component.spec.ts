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
      it('يعرض خطأ الـbackend تحت الحقل', () => {
      component.serverErrors.apply({
        error: {
          message: 'بيانات غير صالحة',
          errorsByField: { title: 'اسم هذه الجائزة موجود بالفعل' },
        },
      });

      expect(component.fieldError('title')).toBe('اسم هذه الجائزة موجود بالفعل');
      expect(component.fieldError('title')).toBeTruthy();
    });

      it('يترك الـbanner فاضيًا إذا كان الخطأ كله على الحقل', () => {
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

      it('يستخدم خطأ الـclient إذا لم يوفّر الـbackend رسالة', () => {
      component.prizeForm.get('title')?.markAsTouched();

      expect(component.fieldError('title')).toBe('اسم الجائزة مطلوب');
    });
  });

  describe('مسح الخطأ عند التعديل', () => {
    it('onFieldInput يمسح الخطأ', () => {
      component.serverErrors.apply({ errorsByField: { title: 'خطأ' } });

      component.onFieldInput('title');

      expect(component.fieldError('title')).toBe('');
    });
  });

  describe('حفظ الجائزة', () => {
    it('يضع أخطاء الحقول في الحالة', () => {
      spyOn(prizeServiceStub, 'addPrize').and.returnValue(
        throwError(() => ({
          status: 400,
          error: {
            success: false,
            message: 'بيانات غير صالحة',
            errorsByField: { title: 'هذه الجائزة مضافة بالفعل' },
            global: [],
          },
        }))
      );

      component.openAddModal();
      component.prizeForm.setValue({ title: PRIZE_TITLES[0] });

      component.savePrize();

      expect(component.fieldError('title')).toBe('هذه الجائزة مضافة بالفعل');
      expect(component.modalErrorMessage).toBe('');
    });

    it('يضع الرسالة العامة في الـbanner', () => {
      spyOn(prizeServiceStub, 'addPrize').and.returnValue(
        throwError(() => ({
          status: 403,
          error: { success: false, message: 'غير مسموح لك بإضافة جوائز' },
        }))
      );

      component.openAddModal();
      component.prizeForm.setValue({ title: PRIZE_TITLES[0] });

      component.savePrize();

      expect(component.modalErrorMessage).toBe('غير مسموح لك بإضافة جوائز');
    });

    it('يمنع الحفظ إذا كان الحقل فاضيًا', () => {
      component.openAddModal();

      component.savePrize();

      expect(component.isSaving).toBe(false);
      expect(component.prizeForm.get('title')?.touched).toBe(true);
    });
  });

  describe('المودال', () => {
    it('openAddModal يمسح الأخطاء السابقة', () => {
      component.serverErrors.apply({ errorsByField: { title: 'خطأ قديم' } });

      component.openAddModal();

      expect(component.fieldError('title')).toBe('');
    });

    it('openEditModal يمسح الأخطاء السابقة', () => {
      component.serverErrors.apply({ errorsByField: { title: 'خطأ قديم' } });

      component.openEditModal({ _id: 'p1', title: PRIZE_TITLES[0] } as any);

      expect(component.fieldError('title')).toBe('');
    });

    it('closeModal يمسح الأخطاء', () => {
      component.serverErrors.apply({ errorsByField: { title: 'خطأ' } });

      component.closeModal();

      expect(component.fieldError('title')).toBe('');
    });
  });

  describe('حذف الجائزة', () => {
    it('يضع الرسالة في banner الحذف', () => {
      spyOn(prizeServiceStub, 'deletePrize').and.returnValue(
        throwError(() => ({
          status: 400,
          error: { success: false, message: 'لا يمكن حذف هذه الجائزة' },
        }))
      );

      component.confirmDelete({ _id: 'p1' } as any);
      component.deletePrize();

      expect(component.modalDeleteError).toBe('لا يمكن حذف هذه الجائزة');
    });
  });
});