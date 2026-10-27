import { of as observableOf, throwError } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';

import { CategoriesManagementComponent } from './categories-management.component';
import { CategoryService } from '../../core/services/category.service';
import { PrizeService } from '../../core/services/prize.service';
import { CATEGORY_TITLES } from '../../core/models/category';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { loadFormRules } from '../../core/services/form-rules.test-helpers';
import { ErrorSummaryComponent } from '../../shared/ui/error-summary/error-summary.component';
import { FieldErrorsComponent } from '../../shared/ui/field-errors/field-errors.component';

describe('CategoriesManagementComponent', () => {
  let component: CategoriesManagementComponent;

  const categoryServiceStub = {
    getCategories: () => observableOf({ data: [] }),
    addCategory: () => observableOf({ message: 'تمت الإضافة' }),
    updateCategory: () => observableOf({ message: 'تم التعديل' }),
    deleteCategory: () => observableOf({ message: 'تم الحذف' }),
  };

  const prizeServiceStub = {
    getPrizes: () => observableOf({ data: [] }),
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [CategoriesManagementComponent, ErrorSummaryComponent, FieldErrorsComponent],
      imports: [ReactiveFormsModule, HttpClientTestingModule],
      providers: [
        { provide: CategoryService, useValue: categoryServiceStub },
        { provide: PrizeService, useValue: prizeServiceStub },
      ],
    })
      .overrideComponent(CategoriesManagementComponent, {
        set: { template: '', styles: [] },
      })
      .compileComponents();

    await loadFormRules();
    const fixture = TestBed.createComponent(CategoriesManagementComponent);
    component = fixture.componentInstance;
    component.ngOnInit();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('عرض أخطاء الـbackend على الحقول', () => {
    it('يوزّع errorsByField على كل حقل', () => {
      component.serverErrors.apply({
        error: {
          message: 'بيانات غير صالحة',
          errorsByField: {
            title: 'اسم الفئة غير موجود في القوائم المسموح بها',
            type: 'هذه الجائزة غير موجودة',
          },
        },
      });

      expect(component.fieldError('title')).toBe(
        'اسم الفئة غير موجود في القوائم المسموح بها'
      );
      expect(component.fieldError('type')).toBe('هذه الجائزة غير موجودة');
    });

    it('يُبقي الـbanner فاضيًا عندما يذهب كل الخطأ إلى الحقول', () => {
      const banner = component.serverErrors.apply({
        error: {
          message: 'بيانات غير صالحة',
          errors: ['[title]: اسم الفئة مطلوب'],
        },
      });

      expect(banner).toBe('');
      expect(component.fieldError('title')).toBe('اسم الفئة مطلوب');
    });

    it('يقرأ أخطاء Zod v4 الإنجليزية ويترجمها', () => {
      component.serverErrors.apply({
        errors: ['[title]: Invalid input: expected string, received undefined'],
      });

      expect(component.fieldError('title')).toBe('هذه القيمة مطلوبة');
    });

    it('خطأ الـbackend يتقدم على خطأ الـclient', () => {
      component.serverErrors.apply({ errorsByField: { type: 'رسالة من الباك' } });
      component.categoryForm.get('type')?.markAsTouched();

      expect(component.fieldError('type')).toBe('رسالة من الباك');
    });

    it('يستخدم خطأ الـclient إذا لم يوفّر الـbackend رسالة', () => {
      component.categoryForm.get('title')?.markAsTouched();

      expect(component.fieldError('title')).toBe('اسم الفئة مطلوب');
    });

    it('لا خطأ = لا رسالة', () => {
      expect(component.fieldError('title')).toBe('');
      expect(component.fieldError('type')).toBe('');
    });
  });

  describe('مسح الخطأ عند تعديل المستخدم الحقل', () => {
    it('onFieldInput يمسح خطأ الحقل فقط', () => {
      component.serverErrors.apply({
        errorsByField: { title: 'خطأ في الاسم', type: 'خطأ في الجائزة' },
      });

      component.onFieldInput('title');

      expect(component.fieldError('title')).toBe('');
      expect(component.fieldError('type')).toBe('خطأ في الجائزة');
    });
  });

  describe('حفظ الفئة', () => {
    it('يضع أخطاء الحقول في الحالة ويترك الـbanner فاضيًا', () => {
      const spy = spyOn(categoryServiceStub, 'updateCategory').and.returnValue(
        throwError(() => ({
          status: 400,
          error: {
            success: false,
            message: 'بيانات غير صالحة',
            errorsByField: { title: 'اسم الفئة مستخدم بالفعل' },
            global: [],
          },
        }))
      );

      spyOn(categoryServiceStub, 'getCategories').and.returnValue(
        observableOf({ data: [] })
      );
      component.prizes = [{ _id: '66a1b2c3d4e5f60718293a4b', title: 'جائزة الجامعة التقديرية' } as any];
      component.openAddModal();
      component.categoryForm.setValue({
        title: CATEGORY_TITLES[0],
        type: '66a1b2c3d4e5f60718293a4b',
      });
      component.modalMode = 'edit';
      component.editingCategory = { _id: 'c1' } as any;

      component.saveCategory();

      expect(component.fieldError('title')).toBe('اسم الفئة مستخدم بالفعل');
      expect(component.modalErrorMessage).toBe('');
      expect(component.isSaving).toBe(false);
    });

    it('يضع الرسالة العامة في الـbanner عندما لا توجد أخطاء حقول', () => {
      spyOn(categoryServiceStub, 'addCategory').and.returnValue(
        throwError(() => ({
          status: 403,
          error: { success: false, message: 'غير مسموح لك بإضافة فئات' },
        }))
      );

      component.prizes = [{ _id: '66a1b2c3d4e5f60718293a4b', title: 'جائزة الجامعة التقديرية' } as any];
      component.openAddModal();
      component.categoryForm.setValue({
        title: CATEGORY_TITLES[0],
        type: '66a1b2c3d4e5f60718293a4b',
      });

      component.saveCategory();

      expect(component.modalErrorMessage).toBe('غير مسموح لك بإضافة فئات');
      expect(component.fieldError('title')).toBe('');
    });

    it('يمنع الحفظ إذا لم يكن الـform valid', () => {
      component.prizes = [{ _id: '66a1b2c3d4e5f60718293a4b', title: 'جائزة الجامعة التقديرية' } as any];
      component.openAddModal();

      component.saveCategory();

      expect(component.isSaving).toBe(false);
      expect(component.categoryForm.get('title')?.touched).toBe(true);
    });
  });

  describe('فتح وإغلاق المودال', () => {
    it('openAddModal يمسح أخطاء المحاولة السابقة', () => {
      component.serverErrors.apply({ errorsByField: { title: 'خطأ قديم' } });
      component.modalErrorMessage = 'خطأ قديم';

      component.openAddModal();

      expect(component.fieldError('title')).toBe('');
      expect(component.modalErrorMessage).toBe('');
    });

    it('openEditModal يمسح أخطاء المحاولة السابقة', () => {
      component.serverErrors.apply({ errorsByField: { type: 'خطأ قديم' } });
      component.modalErrorMessage = 'خطأ قديم';

      component.openEditModal({ _id: 'c1', title: 'x', type: '66a1b2c3d4e5f60718293a4b' } as any);

      expect(component.fieldError('type')).toBe('');
      expect(component.modalErrorMessage).toBe('');
    });

    it('closeModal يمسح الأخطاء', () => {
      component.serverErrors.apply({ errorsByField: { title: 'خطأ قديم' } });

      component.closeModal();

      expect(component.fieldError('title')).toBe('');
    });
  });

  describe('حذف الفئة', () => {
    it('يضع رسالة الخطأ في banner الحذف', () => {
      spyOn(categoryServiceStub, 'deleteCategory').and.returnValue(
        throwError(() => ({
          status: 400,
          error: { success: false, message: 'لا يمكن حذف هذه الفئة' },
        }))
      );

      component.confirmDelete({ _id: 'c1' } as any);
      component.deleteCategory();

      expect(component.modalDeleteError).toBe('لا يمكن حذف هذه الفئة');
    });
  });
});