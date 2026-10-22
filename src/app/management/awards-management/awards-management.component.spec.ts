import { of as observableOf, throwError } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Subject } from 'rxjs';

import { AwardsManagementComponent } from './awards-management.component';
import { AwardService } from '../../core/services/award.service';
import { CategoryService } from '../../core/services/category.service';
import { PrizeService } from '../../core/services/prize.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { loadFormRules } from '../../core/services/form-rules.test-helpers';
import { ErrorSummaryComponent } from '../../shared/ui/error-summary/error-summary.component';
import { FieldErrorsComponent } from '../../shared/ui/field-errors/field-errors.component';

describe('AwardsManagementComponent', () => {
  let component: AwardsManagementComponent;

  // `loadInitialData` بتعمل `forkJoin` على الـprizes/الـcategories/الـawards وبتقرا
  // `.data` من كل واحدة، فالـstub لازم يرجّع الشكل الكامل وإلا وقع الـcomponent.
  const fixedPrize = { _id: 'p1', title: 'جائزة الجامعة التقديرية' };

  let saveReturn: any = observableOf({ message: 'تم' });
  let awardsReturn: any = observableOf({ data: [] });

  const awardServiceStub = {
    getAwards: () => awardsReturn,
    addAward: () => saveReturn,
    updateAward: () => saveReturn,
    deleteAward: () => observableOf({ message: 'تم' }),
    updateAwardStatus: () => observableOf({ message: 'تم' }),
  };

  const categoryServiceStub = {
    getCategories: () => observableOf({ data: [{ _id: 'c1', name: 'فئة' }] }),
  };

  const prizeServiceStub = {
    getPrizes: () => observableOf({ data: [fixedPrize] }),
  };

  const confirmationStub = {
    confirm: () => new Subject<boolean>(),
  };

  beforeEach(async () => {
    saveReturn = observableOf({ message: 'تم' });
    awardsReturn = observableOf({ data: [] });

    await TestBed.configureTestingModule({
      declarations: [AwardsManagementComponent, ErrorSummaryComponent, FieldErrorsComponent],
      imports: [ReactiveFormsModule, HttpClientTestingModule],
      providers: [
        { provide: AwardService, useValue: awardServiceStub },
        { provide: CategoryService, useValue: categoryServiceStub },
        { provide: PrizeService, useValue: prizeServiceStub },
        { provide: ConfirmationService, useValue: confirmationStub },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { data: { prizeType: 'appreciation' } } },
        },
      ],
    })
      .overrideComponent(AwardsManagementComponent, {
        set: { template: '', styles: [] },
      })
      .compileComponents();

    await loadFormRules();
    const fixture = TestBed.createComponent(AwardsManagementComponent);
    component = fixture.componentInstance;
    component.ngOnInit();
    // `openAddModal` و`saveAward` بيرجعوا فورًا لو مفيش الجائزة الثابتة،
    // فبنحطها يدوي بدل ما نسمح على نتيجة `findFixedPrize`.
    component.fixedPrize = fixedPrize as any;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  // `saveAward` بترجع قبل ما تكلم الـbackend لو الفورم مش valid،
  // فبنملي كل الحقول (category اختيارية لكن بنملها للتوافق).
  const openAddWithValidForm = () => {
    component.openAddModal();
    component.awardForm.patchValue({
      title: 'عنوان الجائزة',
      description: 'وصف الجائزة كامل ومفصل',
      startDate: '2026-01-01',
      endDate: '2026-06-01',
      category: 'c1',
    });
  };

  describe('أخطاء الحقول من الـbackend', () => {
    const backendFieldError = (
      errorsByField: Record<string, string>,
      global?: string,
    ) =>
      throwError(() => ({
        error: { errorsByField, global: global || undefined },
      }));

    beforeEach(() => openAddWithValidForm());

    it('يوزّع أخطاء الـbackend على الحقول الصح', () => {
      saveReturn = backendFieldError({
        title: 'العنوان ده مستخدم بالفعل',
        description: 'الوصف قصير أوي',
      });

      component.saveAward();

      expect(component.getFieldError('title')).toBe('العنوان ده مستخدم بالفعل');
      expect(component.getFieldError('description')).toBe('الوصف قصير أوي');
    });

    it('مابداخلش رسالة في الـbanner لما الخطأ كله على حقول', () => {
      saveReturn = backendFieldError({ title: 'العنوان مطلوب' });

      component.saveAward();

      expect(component.modalErrorMessage).toBe('');
    });

    it('يطلع رسالة الـgeneral في الـbanner مع أخطاء الحقول', () => {
      saveReturn = backendFieldError(
        { title: 'العنوان مطلوب' },
        'فيه جائزة مسجلة بالفعل',
      );

      component.saveAward();

      expect(component.modalErrorMessage).toBe('فيه جائزة مسجلة بالفعل');
    });

    it('المطابقة مش حساسة لحالة الأحرف', () => {
      saveReturn = backendFieldError({ startdate: 'تاريخ البداية غير صالح' });

      component.saveAward();

      expect(component.getFieldError('startDate')).toBe(
        'تاريخ البداية غير صالح',
      );
    });

    it('يمسح خطأ الحقل لما المستخدم يعدّله', () => {
      saveReturn = backendFieldError({ title: 'العنوان مستخدم' });
      component.saveAward();
      expect(component.getFieldError('title')).toBe('العنوان مستخدم');

      component.onFieldInput('title');

      expect(component.getFieldError('title')).toBeNull();
    });

    it('خطأ الـbackend يغلب خطأ الـclient', () => {
      const ctrl = component.awardForm.get('title');
      ctrl!.setValue('ab');
      ctrl!.markAsTouched();
      expect(component.getFieldError('title')).toBeTruthy();

      component.serverErrors.apply({
        error: { errorsByField: { title: 'العنوان محجوز من جائزة تانية' } },
      });

      expect(component.getFieldError('title')).toBe(
        'العنوان محجوز من جائزة تانية',
      );
    });

    it('رسائل الـclient بتظهر بعد الـtouched', () => {
      const ctrl = component.awardForm.get('description');
      ctrl!.setValue('قصير');
      ctrl!.markAsTouched();

      // ✅ الرسالة من قواعد الباك (اسم الحقل + الحد الأدنى)
      expect(component.getFieldError('description')).toContain('وصف الجائزة');
    });

    it('مايعرضش خطأ قبل ما المستخدم يلمس الحقل', () => {
      expect(component.getFieldError('title')).toBeNull();
    });

    it('hasFieldError بيتحول true مع رسالة معروضة', () => {
      component.serverErrors.apply({
        error: { errorsByField: { status: 'الحالة دي مش مسموحة' } },
      });

      expect(component.hasFieldError('status')).toBe(true);
      expect(component.hasFieldError('endDate')).toBe(false);
    });

    it('بيوزّع خطأ الفئة على الـselect', () => {
      saveReturn = backendFieldError({ category: 'الفئة دي مش موجودة' });

      component.saveAward();

      expect(component.getFieldError('category')).toBe('الفئة دي مش موجودة');
    });

    it('خطأ حقل مقفول (prize) بيوصل للـbanner مش بيضيع', () => {
      // `prize` بيتقبل برمجيًا وبيتقفل، فمالوش input نعرض فيه الخطأ.
      saveReturn = backendFieldError({ prize: 'في جائزة مسجلة بالفعل' });

      component.saveAward();

      expect(component.getFieldError('prize')).toBe('في جائزة مسجلة بالفعل');
      expect(component.modalErrorMessage).toContain('في جائزة مسجلة بالفعل');
    });

    it('بيمسح الأخطاء لما الـmodal يتفتح للتعديل', () => {
      component.closeModal();
      component.serverErrors.apply({
        error: { errorsByField: { title: 'خطأ' } },
      });

      component.openEditModal({
        _id: 'a1',
        title: 'عنوان',
        description: 'وصف',
      } as any);

      expect(component.serverErrors.hasAny).toBe(false);
    });
  });

  describe('تنظيف الأخطاء', () => {
    beforeEach(async () => {
      component.openAddModal();
      component.serverErrors.apply({
        error: { errorsByField: { title: 'خطأ', description: 'خطأ' } },
      });
    });

    it('بيمسح الأخطاء لما الـmodal يتقفل', () => {
      component.closeModal();

      expect(component.serverErrors.hasAny).toBe(false);
    });

    it('بيمسح الأخطاء لما الـmodal يتفتح للإضافة', () => {
      component.closeModal();
      component.serverErrors.apply({
        error: { errorsByField: { title: 'خطأ' } },
      });

      component.openAddModal();

      expect(component.serverErrors.hasAny).toBe(false);
    });

    it('بيمسح الـbanner مع الأخطاء', () => {
      component.modalErrorMessage = 'رسالة قديمة';

      component.closeModal();

      expect(component.modalErrorMessage).toBe('');
    });
  });
});