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

  // `loadInitialData` تنفّذ `forkJoin` على الـprizes/الـcategories/الـawards وتقرأ
  // `.data` من كل واحدة، فالـstub يجب أن يرجّع الشكل الكامل وإلا وقع الـcomponent.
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
    // `openAddModal` و`saveAward` يرجعان فورًا إذا لم تجدا الجائزة الثابتة،
    // فنضعها يدويًا بدل الاعتماد على نتيجة `findFixedPrize`.
    component.fixedPrize = fixedPrize as any;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  // `saveAward` ترجع قبل مخاطبة الـbackend إذا لم يكن الفورم valid،
  // فنملأ كل الحقول (category اختيارية لكن نملؤها للتوافق).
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

    it('يوزّع أخطاء الـbackend على الحقول الصحيحة', () => {
      saveReturn = backendFieldError({
        title: 'هذا العنوان مستخدم بالفعل',
        description: 'الوصف قصير جدًا',
      });

      component.saveAward();

      expect(component.getFieldError('title')).toBe('هذا العنوان مستخدم بالفعل');
      expect(component.getFieldError('description')).toBe('الوصف قصير جدًا');
    });

    it('لا يضع أي رسالة في الـbanner عندما يذهب كل الخطأ إلى الحقول', () => {
      saveReturn = backendFieldError({ title: 'العنوان مطلوب' });

      component.saveAward();

      expect(component.modalErrorMessage).toBe('');
    });

    it('يُخرج رسالة الـgeneral في الـbanner مع أخطاء الحقول', () => {
      saveReturn = backendFieldError(
        { title: 'العنوان مطلوب' },
        'توجد جائزة مسجلة بالفعل',
      );

      component.saveAward();

      expect(component.modalErrorMessage).toBe('توجد جائزة مسجلة بالفعل');
    });

    it('المطابقة غير حساسة لحالة الأحرف', () => {
      saveReturn = backendFieldError({ startdate: 'تاريخ البداية غير صالح' });

      component.saveAward();

      expect(component.getFieldError('startDate')).toBe(
        'تاريخ البداية غير صالح',
      );
    });

    it('يمسح خطأ الحقل عندما يعدّله المستخدم', () => {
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
        error: { errorsByField: { title: 'العنوان محجوز من جائزة أخرى' } },
      });

      expect(component.getFieldError('title')).toBe(
        'العنوان محجوز من جائزة أخرى',
      );
    });

    it('رسائل الـclient تظهر بعد الـtouched', () => {
      const ctrl = component.awardForm.get('description');
      ctrl!.setValue('قصير');
      ctrl!.markAsTouched();

      // ✅ الرسالة من قواعد الباك (اسم الحقل + الحد الأدنى)
      expect(component.getFieldError('description')).toContain('وصف الجائزة');
    });

    it('لا يعرض خطأ قبل أن يلمس المستخدم الحقل', () => {
      expect(component.getFieldError('title')).toBeNull();
    });

    it('hasFieldError يتحول إلى true مع عرض رسالة', () => {
      component.serverErrors.apply({
        error: { errorsByField: { status: 'هذه الحالة غير مسموحة' } },
      });

      expect(component.hasFieldError('status')).toBe(true);
      expect(component.hasFieldError('endDate')).toBe(false);
    });

    it('يوزّع خطأ الفئة على الـselect', () => {
      saveReturn = backendFieldError({ category: 'هذه الفئة غير موجودة' });

      component.saveAward();

      expect(component.getFieldError('category')).toBe('هذه الفئة غير موجودة');
    });

    it('خطأ الحقل المقفول (prize) يصل إلى الـbanner ولا يضيع', () => {
      // `prize` يُقبل برمجيًا ويُقفل، فليس له input نعرض فيه الخطأ.
      saveReturn = backendFieldError({ prize: 'توجد جائزة مسجلة بالفعل' });

      component.saveAward();

      expect(component.getFieldError('prize')).toBe('توجد جائزة مسجلة بالفعل');
      expect(component.modalErrorMessage).toContain('توجد جائزة مسجلة بالفعل');
    });

    it('يمسح الأخطاء عند فتح الـmodal للتعديل', () => {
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

    it('يمسح الأخطاء عندما يُقفل الـmodal', () => {
      component.closeModal();

      expect(component.serverErrors.hasAny).toBe(false);
    });

    it('يمسح الأخطاء عندما يُفتح الـmodal للإضافة', () => {
      component.closeModal();
      component.serverErrors.apply({
        error: { errorsByField: { title: 'خطأ' } },
      });

      component.openAddModal();

      expect(component.serverErrors.hasAny).toBe(false);
    });

    it('يمسح الـbanner مع الأخطاء', () => {
      component.modalErrorMessage = 'رسالة قديمة';

      component.closeModal();

      expect(component.modalErrorMessage).toBe('');
    });
  });
});