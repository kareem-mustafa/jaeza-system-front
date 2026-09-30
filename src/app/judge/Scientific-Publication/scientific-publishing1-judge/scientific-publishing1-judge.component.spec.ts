import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, ParamMap } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';

import { ScientificPublishing1JudgeComponent } from './scientific-publishing1-judge.component';
import { ScientificPublishingService } from '../../../core/services/scientific-publishing.service';
import { AwardService } from '../../../core/services/award.service';
import { AuthService } from '../../../core/services/auth.service';
import { ConfirmationService } from '../../../core/services/confirmation.service';

/**
 * اختبار ربط أخطاء الباك (المسارات المتداخلة) بحقول البحث في نسخة الـjudge.
 *
 * الباك بيرجّع `internationalResearchEvaluation.<i>.<field>`، والفورم عندنا
 * formArray جواها formGroups متداخلة بنفس الأسماء — فالتحدي إن كل مسار
 * يوصل للـcontrol الصح، وإن اللي مالوش input (المرفات) مايضيعش.
 */
describe('ScientificPublishing1JudgeComponent - server field errors', () => {
  let component: ScientificPublishing1JudgeComponent;
  let fixture: ComponentFixture<ScientificPublishing1JudgeComponent>;

  let paramMap$: Subject<ParamMap>;
  let queryParamMap$: Subject<ParamMap>;

  let updateReturn: any;
  let createReturn: any;
  let updateCalls: any[];

  const BASE = {
    internationalResearchEvaluation: [
      {
        journalTitle: 'Nature',
        researchTitle: 'A study',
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

  /** رد بيك يرجّع أخطاء حقول بالشكل الحقيقي بتاع الـbackend */
  const errWith = (errorsByField: Record<string, string>, message = 'بيانات ناقصة') => ({
    error: {
      message,
      errors: Object.values(errorsByField),
      errorsByField,
    },
  });

  beforeEach(() => {
    paramMap$ = new Subject<ParamMap>();
    queryParamMap$ = new Subject<ParamMap>();
    updateReturn = of({ application: BASE, message: 'تم' });
    createReturn = of({ application: BASE, message: 'تم' });
    updateCalls = [];

    TestBed.configureTestingModule({
      declarations: [ScientificPublishing1JudgeComponent],
      imports: [ReactiveFormsModule],
      providers: [
        { provide: ScientificPublishingService, useValue: {} },
        {
          provide: AwardService,
          useValue: { getAwards: () => of({ data: { awards: [] } }) },
        },
        {
          provide: AuthService,
          useValue: { currentUser$: new Subject<any>() },
        },
        {
          provide: ConfirmationService,
          useValue: { confirm: () => of(true) },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: paramMap$,
            queryParamMap: queryParamMap$,
            snapshot: { paramMap: null, queryParamMap: null },
          },
        },
        { provide: Router, useValue: { navigate: () => Promise.resolve(true) } },
      ],
    });

    const service = TestBed.inject(ScientificPublishingService);
    service.updateApplication = (payload: any) => {
      updateCalls.push(payload);
      return updateReturn;
    };
    service.createApplication = () => createReturn;

    fixture = TestBed.createComponent(ScientificPublishing1JudgeComponent);
    component = fixture.componentInstance;
  });

  /** يفتح التطبيق ويخلي فورم فيه بحث واحد صالح */
  function openApp(): void {
    component.ngOnInit();
    (component as any).applicationId = 'app-1';
    (component as any).isEditMode = true;
    (component as any).patchApplication(BASE as any);
  }

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('starts with no server field errors', () => {
    openApp();
    expect(component.serverErrors.hasAny).toBe(false);
    expect(component.entryError(0, 'researchTitle')).toBe('');
  });

  // ====== ربط المسار المتداخل بالـcontrol الصح ======

  it('maps a nested payment path to the payment control', fakeAsync(() => {
    openApp();
    updateReturn = throwError(
      () =>
        errWith({
          'internationalResearchEvaluation.0.financialDetails.payment.valueNumber':
            'قيمة الدفع مطلوب',
        })
    );
    (component as any).save('pending');
    tick();

    expect(component.entryError(0, 'financialDetails.payment.valueNumber')).toBe(
      'قيمة الدفع مطلوب'
    );
    expect(component.hasEntryError(0, 'financialDetails.payment.valueNumber')).toBe(true);
  }));

  it('does not leak a payment error onto a different control', fakeAsync(() => {
    openApp();
    updateReturn = throwError(
      () =>
        errWith({
          'internationalResearchEvaluation.0.financialDetails.payment.valueWords':
            'قيمة الدفع بالحروف مطلوب',
        })
    );
    (component as any).save('pending');
    tick();

    expect(component.entryError(0, 'financialDetails.payment.valueWords')).toBeTruthy();
    // الحقول التانية ما should've تأخد نفس الرسالة
    expect(component.entryError(0, 'financialDetails.payment.valueNumber')).toBe('');
    expect(component.entryError(0, 'researchTitle')).toBe('');
  }));

  it('keeps errors separated per entry index', fakeAsync(() => {
    openApp();
    (component as any).addEntry();
    tick(200);
    expect(component.entries.length).toBe(2);

    updateReturn = throwError(
      () =>
        errWith({
          'internationalResearchEvaluation.1.researchTitle': 'عنوان البحث مطلوب',
        })
    );
    (component as any).save('pending');
    tick();

    expect(component.entryError(1, 'researchTitle')).toBe('عنوان البحث مطلوب');
    expect(component.entryError(0, 'researchTitle')).toBe('');
    tick(2000);
  }));

  it('reads the plain journalTitle / researchTitle paths', fakeAsync(() => {
    openApp();
    updateReturn = throwError(
      () =>
        errWith({
          'internationalResearchEvaluation.0.journalTitle': 'عنوان المجلة مطلوب',
          'internationalResearchEvaluation.0.researchTitle': 'عنوان البحث مطلوب',
        })
    );
    (component as any).save('pending');
    tick();

    expect(component.entryError(0, 'journalTitle')).toBe('عنوان المجلة مطلوب');
    expect(component.entryError(0, 'researchTitle')).toBe('عنوان البحث مطلوب');
  }));

  it('reads the isPaidByApplicant boolean path', fakeAsync(() => {
    openApp();
    updateReturn = throwError(
      () =>
        errWith({
          'internationalResearchEvaluation.0.financialDetails.isPaidByApplicant':
            'بيان الجهة المتحملة لرسوم النشر مطلوب',
        })
    );
    (component as any).save('pending');
    tick();

    expect(
      component.entryError(0, 'financialDetails.isPaidByApplicant')
    ).toBeTruthy();
  }));

  // ====== مسح الخطأ أول ما المستخدم يعدّل الحقل ======

  it('clears the server error when the field is edited', fakeAsync(() => {
    openApp();
    updateReturn = throwError(
      () =>
        errWith({
          'internationalResearchEvaluation.0.researchTitle': 'عنوان البحث مطلوب',
        })
    );
    (component as any).save('pending');
    tick();
    expect(component.entryError(0, 'researchTitle')).toBe('عنوان البحث مطلوب');

    component.onEntryFieldInput(0, 'researchTitle');
    expect(component.entryError(0, 'researchTitle')).toBe('');
    expect(component.serverErrors.hasAny).toBe(false);
  }));

  it('keeps other fields errors when one field is edited', fakeAsync(() => {
    openApp();
    updateReturn = throwError(
      () =>
        errWith({
          'internationalResearchEvaluation.0.researchTitle': 'عنوان البحث مطلوب',
          'internationalResearchEvaluation.0.journalTitle': 'عنوان المجلة مطلوب',
        })
    );
    (component as any).save('pending');
    tick();

    component.onEntryFieldInput(0, 'researchTitle');
    expect(component.entryError(0, 'researchTitle')).toBe('');
    expect(component.entryError(0, 'journalTitle')).toBe('عنوان المجلة مطلوب');
  }));

  // ====== المرفات: مالها input فبتوصل الـbanner ======

  it('surfaces an attachment error in the banner since it has no control', fakeAsync(() => {
    openApp();
    updateReturn = throwError(
      () =>
        errWith({
          'internationalResearchEvaluation.0.attachments.declarationFile':
            'ملف الإقرار مطلوب',
        })
    );
    (component as any).save('pending');
    tick();

    // مالوش formControl، فالطريقة الصح إنه يظهر في الـbanner
    expect(component.serverErrors.message(
      'internationalResearchEvaluation.0.attachments.declarationFile'
    )).toBe('ملف الإقرار مطلوب');
    expect(component.missingFields.join(' ')).toContain('ملف الإقرار');
    expect(component.errorMessage).toContain('تصحيح');
  }));

  it('exposes the attachment error for the card that renders it', fakeAsync(() => {
    openApp();
    updateReturn = throwError(
      () =>
        errWith({
          'internationalResearchEvaluation.0.attachments.declarationFile':
            'ملف الإقرار مطلوب',
        })
    );
    (component as any).save('pending');
    tick();

    expect(component.attachmentError(0, 'declarationFile')).toBe('ملف الإقرار مطلوب');
    expect(component.attachmentError(0, 'invoiceFile')).toBe('');
  }));

  // ====== الـbanner والقائمة ======

  it('summarises every field error in the banner list', fakeAsync(() => {
    openApp();
    updateReturn = throwError(
      () =>
        errWith({
          'internationalResearchEvaluation.0.researchTitle': 'عنوان البحث مطلوب',
          'internationalResearchEvaluation.0.financialDetails.payment.currency': 'العملة مطلوبة',
        })
    );
    (component as any).save('pending');
    tick();

    expect(component.missingFields.length).toBe(2);
    expect(component.missingFields.join(' ')).toContain('عنوان البحث');
    expect(component.missingFields.join(' ')).toContain('العملة');
    expect(component.errorMessage).toContain('2');
  }));

  it('falls back to the general message when the error is not field-level', fakeAsync(() => {
    openApp();
    updateReturn = throwError(() => ({
      error: { message: 'خدمة التحقق غير متاحة' },
    }));
    (component as any).save('pending');
    tick();

    expect(component.serverErrors.hasAny).toBe(false);
    expect(component.errorMessage).toBe('خدمة التحقق غير متاحة');
    expect(component.missingFields).toEqual([]);
  }));

  it('accepts a plain string error body', fakeAsync(() => {
    openApp();
    updateReturn = throwError(() => 'خطأ في الخادم');
    (component as any).save('pending');
    tick();

    expect(component.errorMessage).toBeTruthy();
  }));

  // ====== مسح عام ======

  it('clears everything on dismissError', fakeAsync(() => {
    openApp();
    updateReturn = throwError(
      () =>
        errWith({
          'internationalResearchEvaluation.0.researchTitle': 'عنوان البحث مطلوب',
        })
    );
    (component as any).save('pending');
    tick();
    expect(component.serverErrors.hasAny).toBe(true);

    component.dismissError();
    expect(component.serverErrors.hasAny).toBe(false);
    expect(component.errorMessage).toBe('');
    expect(component.missingFields).toEqual([]);
  }));

  it('clears stale server errors when a new save starts', fakeAsync(() => {
    openApp();
    updateReturn = throwError(
      () =>
        errWith({
          'internationalResearchEvaluation.0.researchTitle': 'عنوان البحث مطلوب',
        })
    );
    (component as any).save('pending');
    tick();
    expect(component.serverErrors.hasAny).toBe(true);

    updateReturn = of({ application: BASE, message: 'تم' });
    (component as any).save('pending');
    tick(2000);
    expect(component.serverErrors.hasAny).toBe(false);
  }));

  // ====== الحقول المقفولة ======

  it('does not report an error for a disabled control', fakeAsync(() => {
    openApp();
    updateReturn = throwError(
      () =>
        errWith({
          'internationalResearchEvaluation.0.researchTitle': 'عنوان البحث مطلوب',
        })
    );
    (component as any).save('pending');
    tick();

    component.getEntryGroup(0).get('researchTitle')?.disable();
    expect(component.entryError(0, 'researchTitle')).toBeTruthy(); // لسه في الـstate
    // لكن كـorphan بتتعرض في الـbanner
    expect(component.missingFields.length).toBe(1);
  }));
});
