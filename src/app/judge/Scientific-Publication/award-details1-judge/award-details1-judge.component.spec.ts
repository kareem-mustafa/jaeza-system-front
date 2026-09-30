import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';

import { AwardDetails1JudgeComponent } from './award-details1-judge.component';
import { AwardService } from '../../../core/services/award.service';
import { ScientificPublishingService } from '../../../core/services/scientific-publishing.service';
import { AuthService } from '../../../core/services/auth.service';
import { ConfirmationService } from '../../../core/services/confirmation.service';

/**
 * صفحة العرض مافيش فيها form، فمافيش input نربط خطأ الحقل بيه.
 * الاختبار بيتأكد إن أسباب الـvalidation كلها بتبان للمستخدم كقائمة،
 * مش بتتمسح في الصمت زي ما كان بيحصل مع errors['_form'] بس.
 */
describe('AwardDetails1JudgeComponent - field error list', () => {
  let component: AwardDetails1JudgeComponent;
  let fixture: ComponentFixture<AwardDetails1JudgeComponent>;

  let createReturn: any;
  let updateReturn: any;

  const APP = {
    _id: 'app-1',
    awardId: 'award-1',
    status: 'draft',
    internationalResearchEvaluation: [
      {
        journalTitle: 'Nature',
        researchTitle: 'A study',
        researchAuthors: ['أحمد'],
        financialDetails: {
          isPaidByApplicant: true,
          payment: {
            valueNumber: 100,
            valueWords: 'مائة',
            currency: 'EGP',
            date: '2026-01-01',
            name: 'أحمد',
            receiptNumber: 'R-1',
            method: 'نقدي',
          },
        },
      },
    ],
  };

  /** رد الباك الحقيقي: المسارات في errorsByField */
  const backendErr = (errorsByField: Record<string, string>, message = 'بيانات ناقصة') => ({
    error: {
      success: false,
      message,
      errors: ['البحث رقم 1: بعض البيانات ناقصة'],
      errorsByField,
    },
  });

  beforeEach(() => {
    createReturn = of({ application: APP, message: 'تم' });
    updateReturn = of({ application: APP, message: 'تم' });

    TestBed.configureTestingModule({
      declarations: [AwardDetails1JudgeComponent],
      providers: [
        {
          provide: AwardService,
          useValue: {
            getAwards: () => of({ data: { awards: [] } }),
            getAwardById: () => of({ award: null }),
          },
        },
        { provide: ScientificPublishingService, useValue: {} },
        { provide: AuthService, useValue: { currentUser$: new Subject<any>() } },
        {
          provide: ConfirmationService,
          useValue: { confirm: () => of(true) },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParams: of({ awardId: 'award-1' }),
            paramMap: of(new Map()),
            snapshot: { paramMap: new Map(), queryParamMap: new Map() },
          },
        },
        { provide: Router, useValue: { navigate: () => Promise.resolve(true) } },
      ],
    });

    const sp = TestBed.inject(ScientificPublishingService);
    sp.createApplication = () => createReturn;
    sp.updateApplication = () => updateReturn;

    fixture = TestBed.createComponent(AwardDetails1JudgeComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  function withApp(): void {
    component.application = APP as any;
  }

  // ====== أخطاء الـclient ======

  it('shows client validation reasons that used to be swallowed', () => {
    withApp();
    // submitPending أول حاجة بتعمل validateApplication
    // مفيش awardId في الـpayload بعد ما نغيّره
    component.application = { ...APP, awardId: '' } as any;
    (component as any).submitPending();

    expect(component.hasFieldErrors).toBe(true);
    expect(component.alertMessage).toBeTruthy();
    expect(component.fieldErrorList.join(' ')).toContain('الجائزة');
  });

  it('labels entry errors with the research number', () => {
    withApp();
    component.application = {
      ...APP,
      internationalResearchEvaluation: [{ researchAuthors: ['أحمد'] }],
    } as any;
    (component as any).submitPending();

    const list = component.fieldErrorList.join(' ');
    expect(list).toContain('البحث رقم 1');
    expect(list).toContain('عنوان المجلة');
    expect(list).toContain('عنوان البحث');
  });

  it('labels a second entry with its own number', () => {
    withApp();
    component.application = {
      ...APP,
      internationalResearchEvaluation: [
        { journalTitle: 'A', researchTitle: 'x', researchAuthors: ['a'] },
        { researchAuthors: ['b'] },
      ],
    } as any;
    (component as any).submitPending();

    const list = component.fieldErrorList.join(' ');
    expect(list).toContain('البحث رقم 2');
    expect(list).not.toContain('البحث رقم 1');
  });

  // ====== أخطاء الباك ======

  it('surfaces backend errorsByField as a readable list', fakeAsync(() => {
    withApp();
    updateReturn = throwError(() =>
      backendErr({
        'internationalResearchEvaluation.0.researchTitle': 'عنوان البحث مطلوب',
        'internationalResearchEvaluation.0.financialDetails.payment.currency': 'العملة مطلوبة',
      })
    );
    (component as any).saveDraft();
    tick(3100);

    expect(component.hasFieldErrors).toBe(true);
    const list = component.fieldErrorList.join(' ');
    expect(list).toContain('عنوان البحث');
    expect(list).toContain('العملة');
    expect(list).toContain('البحث رقم 1');
  }));

  it('does not repeat the same reason twice', fakeAsync(() => {
    withApp();
    updateReturn = throwError(() =>
      backendErr({
        'internationalResearchEvaluation.0.researchTitle': 'عنوان البحث مطلوب',
      })
    );
    (component as any).saveDraft();
    tick(3100);

    expect(component.fieldErrorList.length).toBe(1);
  }));

  it('keeps an unmapped backend path visible with its raw name', fakeAsync(() => {
    withApp();
    updateReturn = throwError(() =>
      backendErr({ 'someBrandNewField': 'حقل جديد من الباك' })
    );
    (component as any).saveDraft();
    tick(3100);

    expect(component.fieldErrorList.join(' ')).toContain('someBrandNewField');
  }));

  // ====== الرسالة العامة ======

  it('falls back to the general message for non-field errors', fakeAsync(() => {
    withApp();
    updateReturn = throwError(() => ({
      error: { success: false, message: 'خدمة التحقق غير متاحة' },
    }));
    (component as any).saveDraft();
    tick(3100);

    expect(component.serverErrors.hasAny).toBe(false);
    expect(component.alertMessage).toBe('خدمة التحقق غير متاحة');
  }));

  it('uses the first field reason as headline when the backend sends no banner', fakeAsync(() => {
    withApp();
    updateReturn = throwError(() => ({
      error: {
        success: false,
        message: 'البيانات محتاجة تصحيح',
        errorsByField: {
          'internationalResearchEvaluation.0.researchTitle': 'عنوان البحث مطلوب',
        },
      },
    }));
    (component as any).saveDraft();
    tick(3100);

    // مفيش reasons عامة، فالـalert بياخد أول سبب مفصّل
    expect(component.errors['_form']).toBeFalsy();
    expect(component.alertMessage).toContain('عنوان البحث مطلوب');
    expect(component.fieldErrorList.length).toBe(1);
  }));

  it('prefers the general reason when the backend sends one', fakeAsync(() => {
    withApp();
    updateReturn = throwError(() => ({
      error: {
        success: false,
        message: 'البيانات محتاجة تصحيح',
        errors: ['سبب عام'],
        errorsByField: {
          'internationalResearchEvaluation.0.researchTitle': 'عنوان البحث مطلوب',
        },
      },
    }));
    (component as any).saveDraft();
    tick(3100);

    expect(component.alertMessage).toBe('سبب عام');
    expect(component.fieldErrorList.length).toBe(1);
  }));

  it('accepts a plain string error body', fakeAsync(() => {
    withApp();
    updateReturn = throwError(() => 'خطأ في الخادم');
    (component as any).saveDraft();
    tick(3100);

    expect(component.alertMessage).toBeTruthy();
  }));

  // ====== مسح ======

  it('clears the list on a new attempt', fakeAsync(() => {
    withApp();
    updateReturn = throwError(() =>
      backendErr({ 'internationalResearchEvaluation.0.researchTitle': 'عنوان البحث مطلوب' })
    );
    (component as any).saveDraft();
    tick(3100);
    expect(component.hasFieldErrors).toBe(true);

    updateReturn = of({ application: APP, message: 'تم' });
    (component as any).saveDraft();
    tick(3100);
    expect(component.hasFieldErrors).toBe(false);
    expect(component.serverErrors.hasAny).toBe(false);
  }));

  it('starts empty', () => {
    expect(component.hasFieldErrors).toBe(false);
    expect(component.fieldErrorList).toEqual([]);
    expect(component.alertMessage).toBe('');
  });
});
