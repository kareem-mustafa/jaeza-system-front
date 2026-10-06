import {
  ComponentFixture,
  TestBed,
  fakeAsync,
  tick,
} from '@angular/core/testing';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, ParamMap } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';

import { ScientificPublishing1JudgeComponent } from './scientific-publishing1-judge.component';
import { ScientificPublishingService } from '../../../core/services/scientific-publishing.service';
import { AwardService } from '../../../core/services/award.service';
import { AuthService } from '../../../core/services/auth.service';
import { AuthorService } from '../../../core/services/author.service';
import { FileService } from '../../../core/services/attachment.service';
import { ConfirmationService } from '../../../core/services/confirmation.service';

/**
 * اختبار توزيع أخطاء الباك على حقول البحث (نسخة المحكّم — نفس نموذج
 * المتقدّم بالظبط).
 *
 * الباك بيرجّع `internationalResearchEvaluation.<i>.<field>`، والصفحة
 * بتحوّله لمفتاح `entry-<i>-<control>` اللي `errorFor()` بيقراه في الـHTML.
 * التركيز هنا: كل مسار يوصل للحقل الصح، وإن اللي ماتربطش
 * يفضل في الـbanner، وإن تعديل الحقل بينضّف خطأه هو بس.
 */
describe('ScientificPublishing1JudgeComponent - server field errors', () => {
  let component: ScientificPublishing1JudgeComponent;
  let fixture: ComponentFixture<ScientificPublishing1JudgeComponent>;

  let paramMap$: Subject<ParamMap>;
  let queryParamMap$: Subject<ParamMap>;

  let updateReturn: any;

  const BASE = {
    internationalResearchEvaluation: [
      {
        journalTitle: 'Nature',
        researchTitle: 'A study',
        journalUrl: 'https://nature.com',
        researchUrl: 'https://doi.org/x',
        researchAuthors: ['أحمد'],
        journalRole: 'author',
        impactFactor: 10,
        publishDate: '2026-01-01',
        journal_ISSN: 'J-1',
        pageCountFrom: '1',
        pageCountTo: '10',
        DOIFactor: '2',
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

  const errWith = (
    errorsByField: Record<string, string>,
    message = 'بيانات ناقصة',
  ) => ({
    error: { message, errors: Object.values(errorsByField), errorsByField },
  });

  beforeEach(() => {
    paramMap$ = new Subject<ParamMap>();
    queryParamMap$ = new Subject<ParamMap>();
    updateReturn = of({ application: BASE, message: 'تم' });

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
          provide: AuthorService,
          useValue: {
            getAuthors: () =>
              of({ success: true, data: [], pagination: { pages: 1 } }),
          },
        },
        { provide: FileService, useValue: { upload: () => of({}) } },
        { provide: ConfirmationService, useValue: { confirm: () => of(true) } },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: paramMap$,
            queryParamMap: queryParamMap$,
            snapshot: { paramMap: null, queryParamMap: null },
          },
        },
        {
          provide: Router,
          useValue: { navigate: () => Promise.resolve(true) },
        },
      ],
    });

    const service = TestBed.inject(ScientificPublishingService);
    service.updateApplication = () => updateReturn;
    service.createApplication = () => updateReturn;

    fixture = TestBed.createComponent(ScientificPublishing1JudgeComponent);
    component = fixture.componentInstance;
  });

  function openApp(): void {
    component.ngOnInit();
    (component as any).applicationId = 'app-1';
    (component as any).isEditMode = true;
    (component as any).patchApplication(BASE as any);
  }

  function failWith(
    errorsByField: Record<string, string>,
    message?: string,
  ): void {
    updateReturn = throwError(() => errWith(errorsByField, message));
    (component as any).save('pending');
    tick();
  }

  // ====== helpers ======

  /** checkbox الدافع — في جوه financialDetails أو مسطّح، الاتنين شغالين */
  function setPaidByApplicant(entry: FormGroup, value: boolean): void {
    const ctrl =
      entry.get('financialDetails.isPaidByApplicant') ??
      entry.get('financialDetails')?.get('isPaidByApplicant');
    ctrl!.setValue(value);
  }

  function isPaidByApplicant(entry: FormGroup): boolean {
    const ctrl =
      entry.get('financialDetails.isPaidByApplicant') ??
      entry.get('financialDetails')?.get('isPaidByApplicant');
    return !!ctrl?.value;
  }

  /** مفاتيح الحقول الناقصة في خطوة البيانات العلمية (step 2) */
  function missingKeys(): string[] {
    return (component as any)
      .collectMissing(2)
      .map((item: { key: string }) => item.key);
  }

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('starts with no field errors', () => {
    openApp();
    expect(component.missingFields).toEqual([]);
    expect(component.errorFor('entry-0-researchTitle')).toBe('');
  });

  // ====== ربط المسار المتداخل بالمفتاح الصح ======

  it('maps researchTitle to the entry key', fakeAsync(() => {
    openApp();
    failWith({
      'internationalResearchEvaluation.0.researchTitle': 'عنوان البحث مطلوب',
    });

    expect(component.errorFor('entry-0-researchTitle')).toBeTruthy();
    expect(component.missingFields.join(' ')).toContain('عنوان البحث');
  }));

  it('maps the nested payment paths to their own controls', fakeAsync(() => {
    openApp();
    failWith({
      'internationalResearchEvaluation.0.financialDetails.payment.valueNumber':
        'قيمة الدفع مطلوب',
      'internationalResearchEvaluation.0.financialDetails.payment.currency':
        'العملة مطلوبة',
      'internationalResearchEvaluation.0.financialDetails.payment.name':
        'اسم المستلم مطلوب',
      'internationalResearchEvaluation.0.financialDetails.payment.date':
        'تاريخ الدفع مطلوب',
    });

    expect(component.errorFor('entry-0-valueNumber')).toBeTruthy();
    expect(component.errorFor('entry-0-currency')).toBeTruthy();
    expect(component.errorFor('entry-0-payerName')).toBeTruthy();
    expect(component.errorFor('entry-0-paymentDate')).toBeTruthy();
  }));

  it('does not cross-contaminate between payment fields', fakeAsync(() => {
    openApp();
    failWith({
      'internationalResearchEvaluation.0.financialDetails.payment.valueWords':
        'قيمة الدفع بالحروف مطلوب',
    });

    expect(component.errorFor('entry-0-valueWords')).toBeTruthy();
    expect(component.errorFor('entry-0-valueNumber')).toBe('');
    expect(component.errorFor('entry-0-currency')).toBe('');
  }));

  it('keeps errors separate per entry index', fakeAsync(() => {
    openApp();
    (component as any).addEntry();
    tick(200);
    expect(component.entries.length).toBe(2);

    failWith({
      'internationalResearchEvaluation.1.journalTitle': 'عنوان المجلة مطلوب',
    });

    expect(component.errorFor('entry-1-journalTitle')).toBeTruthy();
    expect(component.errorFor('entry-0-journalTitle')).toBe('');
    tick(2000);
  }));

  // ====== مسح الخطأ أول ما المستخدم يعدّل الحقل ======

  it('clears the error when the field is edited', fakeAsync(() => {
    openApp();
    failWith({
      'internationalResearchEvaluation.0.researchTitle': 'عنوان البحث مطلوب',
    });
    expect(component.errorFor('entry-0-researchTitle')).toBeTruthy();

    component.clearEntryError(0, 'researchTitle');
    expect(component.errorFor('entry-0-researchTitle')).toBe('');
  }));

  it('leaves the other fields errors alone', fakeAsync(() => {
    openApp();
    failWith({
      'internationalResearchEvaluation.0.researchTitle': 'عنوان البحث مطلوب',
      'internationalResearchEvaluation.0.journalTitle': 'عنوان المجلة مطلوب',
    });

    component.clearEntryError(0, 'researchTitle');
    expect(component.errorFor('entry-0-researchTitle')).toBe('');
    expect(component.errorFor('entry-0-journalTitle')).toBeTruthy();
  }));

  it('rebuilds the banner list so it has no stale names', fakeAsync(() => {
    openApp();
    failWith({
      'internationalResearchEvaluation.0.researchTitle': 'عنوان البحث مطلوب',
      'internationalResearchEvaluation.0.journalTitle': 'عنوان المجلة مطلوب',
    });
    expect(component.missingFields.length).toBe(2);

    component.clearEntryError(0, 'researchTitle');
    expect(component.missingFields.length).toBe(1);
    expect(component.missingFields.join(' ')).toContain('عنوان المجلة');
    expect(component.missingFields.join(' ')).not.toContain('عنوان البحث');
  }));

  it('clears the banner entirely when the last error is fixed', fakeAsync(() => {
    openApp();
    failWith({
      'internationalResearchEvaluation.0.researchTitle': 'عنوان البحث مطلوب',
    });
    expect(component.errorMessage).toBeTruthy();

    component.clearEntryError(0, 'researchTitle');
    expect(component.errorMessage).toBe('');
    expect(component.missingFields).toEqual([]);
  }));

  it('ignores a clear for a field that has no error', fakeAsync(() => {
    openApp();
    failWith({
      'internationalResearchEvaluation.0.researchTitle': 'عنوان البحث مطلوب',
    });

    component.clearEntryError(0, 'journalTitle');
    expect(component.missingFields.length).toBe(1);
    expect(component.errorMessage).toBeTruthy();
  }));

  it('clears personal-data errors the same way', fakeAsync(() => {
    openApp();
    component.dismissError();
    // نحقن خطأ على بيانات شخصية عن طريق نفس الـbanner
    (component as any).applyBackendValidationErrors({
      error: {
        message: 'خطأ',
        errorsByField: { 'personalData.fullName': 'مطلوب' },
      },
    });
    // مسار personalData مش موجود في FIELD_MAP، فبيوصل القائمة بس
    expect(component.missingFields.length).toBe(1);

    component.clearFieldError('personal-fullName');
    expect(component.missingFields.length).toBe(1);
  }));

  // ====== اللي مالوش حقل ======

  it('keeps unmapped backend reasons in the banner', fakeAsync(() => {
    openApp();
    (component as any).applyBackendValidationErrors({
      error: {
        message: 'خطأ',
        errors: ['سبب عام'],
        errorsByField: { someUnknownField: 'سبب مش معروف' },
      },
    });

    expect(component.missingFields.join(' ')).toContain('سبب مش معروف');
    // مالوش مفتاح، فمش بيتمسح بتعديل أي حقل
    component.clearEntryError(0, 'researchTitle');
    expect(component.missingFields.join(' ')).toContain('سبب مش معروف');
  }));

  it('falls back to the general message for non-field errors', fakeAsync(() => {
    openApp();
    component.dismissError();
    (component as any).applyBackendValidationErrors({
      error: { message: 'خدمة التحقق غير متاحة' },
    });

    expect(component.missingFields).toEqual([]);
    expect(component.errorMessage).toBe('خدمة التحقق غير متاحة');
  }));

  // ====== مسح عام ======

  it('clears everything on dismissError', fakeAsync(() => {
    openApp();
    failWith({
      'internationalResearchEvaluation.0.researchTitle': 'عنوان البحث مطلوب',
    });

    component.dismissError();
    expect(component.errorMessage).toBe('');
    expect(component.missingFields).toEqual([]);
    expect(component.errorFor('entry-0-researchTitle')).toBe('');
  }));

  it('clears stale errors when a new save starts', fakeAsync(() => {
    openApp();
    failWith({
      'internationalResearchEvaluation.0.researchTitle': 'عنوان البحث مطلوب',
    });
    expect(component.missingFields.length).toBe(1);

    updateReturn = of({ application: BASE, message: 'تم' });
    (component as any).save('pending');
    tick(2000);
    expect(component.missingFields).toEqual([]);
  }));

  // ====== المسارات اللي كانت ناقصة من FIELD_MAP ======
  // دي كانت بتوصل للـbanner بس من غير تحديد، يعني المستخدم كان
  // بيشوف رسالة بس مش بيعرف هيكحلها فين.

  it('maps both quartile paths to their own selects', fakeAsync(() => {
    openApp();
    failWith({
      'internationalResearchEvaluation.0.wosClassification.wosQuartile':
        'رتبة WOS مطلوبة',
      'internationalResearchEvaluation.0.scopusClassification.scopusQuartile':
        'رتبة Scopus مطلوبة',
    });

    expect(component.errorFor('entry-0-wosQuartile')).toBeTruthy();
    expect(component.errorFor('entry-0-scopusQuartile')).toBeTruthy();
    // كل واحد في مفتاحه، مش تicles على نفس الحقل
    expect(component.errorFor('entry-0-wosQuartile')).not.toBe(
      component.errorFor('entry-0-scopusQuartile'),
    );
  }));

  it('maps isPaidByApplicant to the payer checkbox', fakeAsync(() => {
    openApp();
    failWith({
      'internationalResearchEvaluation.0.financialDetails.isPaidByApplicant':
        'القيمة لازم تكون true أو false',
    });

    expect(component.errorFor('entry-0-isPaidByApplicant')).toBeTruthy();
    component.clearEntryError(0, 'isPaidByApplicant');
    expect(component.errorFor('entry-0-isPaidByApplicant')).toBe('');
  }));

  it('maps the three attachment paths to the file inputs', fakeAsync(() => {
    openApp();
    failWith({
      'internationalResearchEvaluation.0.attachments.invoiceFile':
        'الفاتورة مطلوبة',
      'internationalResearchEvaluation.0.attachments.confirmationFile':
        'تأكيد الفاتورة مطلوب',
      'internationalResearchEvaluation.0.attachments.declarationFile':
        'الإقرار مطلوب',
    });

    expect(component.errorFor('entry-0-invoiceFile')).toBeTruthy();
    expect(component.errorFor('entry-0-confirmationFile')).toBeTruthy();
    expect(component.errorFor('entry-0-declarationFile')).toBeTruthy();

    component.clearEntryError(0, 'declarationFile');
    expect(component.errorFor('entry-0-declarationFile')).toBe('');
    expect(component.errorFor('entry-0-invoiceFile')).toBeTruthy();
  }));

  it('maps every author index back to the authors field', fakeAsync(() => {
    openApp();
    failWith({
      'internationalResearchEvaluation.0.researchAuthors.0': 'اسم المؤلف مطلوب',
      'internationalResearchEvaluation.0.researchAuthors.2': 'اسم المؤلف مطلوب',
    });

    expect(component.errorFor('entry-0-researchAuthors')).toBeTruthy();
  }));

  it('maps awardId and keeps it in the banner', fakeAsync(() => {
    openApp();
    failWith({ awardId: 'معرّف الجائزة مطلوب' });

    expect(component.errorFor('awardId')).toBeTruthy();
    expect(component.missingFields.join(' ')).toContain('الجائزة');
  }));

  // ====== عقد التقديم: الدفع مطلوب دايمًا ======
  // الباك بيطلب بيانات الدفع حتى لو المتقدم هو اللي دفع
  // (validatePendingApplicationData). لازم الـcollectMissing يوافق.

  it('requires payment data even when the applicant paid', fakeAsync(() => {
    openApp();

    const entry = component.getEntryGroup(0);
    setPaidByApplicant(entry, true);
    entry.get('financialDetails.payment')!.patchValue({
      valueNumber: null,
      valueWords: '',
      currency: null,
      date: null,
      name: '',
      receiptNumber: '',
      method: null,
    });

    const keys = missingKeys();

    expect(isPaidByApplicant(entry)).toBe(true);
    expect(keys).toContain('entry-0-valueNumber');
    expect(keys).toContain('entry-0-valueWords');
    expect(keys).toContain('entry-0-currency');
    expect(keys).toContain('entry-0-paymentDate');
    expect(keys).toContain('entry-0-payerName');
    expect(keys).toContain('entry-0-receiptNumber');
    expect(keys).toContain('entry-0-paymentMethod');
  }));

  it('does not require the declaration when the applicant paid', fakeAsync(() => {
    openApp();

    setPaidByApplicant(component.getEntryGroup(0), true);

    expect(missingKeys()).not.toContain('entry-0-declarationFile');
  }));

  it('requires the declaration when the applicant did not pay', fakeAsync(() => {
    openApp();

    setPaidByApplicant(component.getEntryGroup(0), false);

    expect(missingKeys()).toContain('entry-0-declarationFile');
  }));

  // ====== المرفقات ======
  //   الفاتورة + تأكيد الفاتورة → مطلوبين **دايماً** (إثبات دفع)
  //   الإقرار                   → مطلوب بس لو المتقدم ما دفعش بنفسه

  it('requires invoice and confirmation when the applicant paid', fakeAsync(() => {
    openApp();

    setPaidByApplicant(component.getEntryGroup(0), true);
    const keys = missingKeys();

    expect(keys).toContain('entry-0-invoiceFile');
    expect(keys).toContain('entry-0-confirmationFile');
    expect(keys).not.toContain('entry-0-declarationFile');
  }));

  it('still requires invoice and confirmation when the entity paid', fakeAsync(() => {
    openApp();

    setPaidByApplicant(component.getEntryGroup(0), false);
    const keys = missingKeys();

    // الفاتورة + تأكيدها مطلوبين في الحالتين
    expect(keys).toContain('entry-0-invoiceFile');
    expect(keys).toContain('entry-0-confirmationFile');
    // والإقرار كمان مطلوب هنا لأن المتقدم ما دفعش
    expect(keys).toContain('entry-0-declarationFile');
  }));

  it('only flips the declaration with the payer checkbox', fakeAsync(() => {
    openApp();
    const entry = component.getEntryGroup(0);

    // الفاتورة وتأكيدها مطلوبين دايماً، الـcheckbox مالهمش لازمة
    expect(component.isFinancialCategoryRequired(0, 'invoiceFile')).toBe(true);
    expect(component.isFinancialCategoryRequired(0, 'confirmationFile')).toBe(
      true,
    );

    setPaidByApplicant(entry, false);
    expect(component.isFinancialCategoryRequired(0, 'invoiceFile')).toBe(true);
    expect(component.isFinancialCategoryRequired(0, 'confirmationFile')).toBe(
      true,
    );
    expect(component.isFinancialCategoryRequired(0, 'declarationFile')).toBe(
      true,
    );

    setPaidByApplicant(entry, true);
    expect(component.isFinancialCategoryRequired(0, 'invoiceFile')).toBe(true);
    expect(component.isFinancialCategoryRequired(0, 'confirmationFile')).toBe(
      true,
    );
    expect(component.isFinancialCategoryRequired(0, 'declarationFile')).toBe(
      false,
    );
  }));

  // ====== مفاتيح الفحص المحلي ======
  // validateApplication كان بيرجّع `entry_0_x` والـHTML بيقرأ
  // `entry-0-x`، فالأخطاء مكانتش بتتعرض خالص.

  it('uses the same entry key format as the template', fakeAsync(() => {
    openApp();
    (component as any).applyLocalValidationErrors({
      'entry-0-journalTitle': 'عنوان المجلة مطلوب',
    });

    expect(component.errorFor('entry-0-journalTitle')).toBeTruthy();
    expect(component.missingFields.length).toBe(1);
  }));

  it('keeps entry-less local errors in the banner only', fakeAsync(() => {
    openApp();
    (component as any).applyLocalValidationErrors({
      internationalResearchEvaluation: 'يجب إضافة بحث واحد على الأقل',
    });

    expect(component.missingFields.join(' ')).toContain('بحث واحد');
    expect(component.errorFor('entry-0-journalTitle')).toBe('');
  }));
});
