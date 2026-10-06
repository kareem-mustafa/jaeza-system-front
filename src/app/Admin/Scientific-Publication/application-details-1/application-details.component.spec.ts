import { of as observableOf, throwError, Subject } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, ParamMap } from '@angular/router';

import { ApplicationDetailsComponent } from './application-details.component';
import { ScientificPublishingService } from '../../../core/services/scientific-publishing.service';
import { AuthService } from '../../../core/services/auth.service';
import { FileService } from '../../../core/services/attachment.service';
import { ConfirmationService } from '../../../core/services/confirmation.service';
import { NotificationService } from '../../../core/services/notification.service';
import { AuthorService } from '../../../core/services/author.service';

describe('ApplicationDetailsComponent', () => {
  let component: ApplicationDetailsComponent;

  // المسارات اللي بيرجّعها الـbackend في `errorsByField` — الشكل الحقيقي
  // جاي من `validatePendingApplicationData` في الـcontroller.
  const PREFIX = 'internationalResearchEvaluation';

  let updateReturn: any = observableOf({ application: {} });

  const publishingStub = {
    getApplication: () => observableOf({ application: { _id: 'a1' } }),
    updateApplication: () => updateReturn,
    updateApplicationStatus: () => observableOf({ message: 'تم' }),
    updateJournalEntryStatus: () => observableOf({ message: 'تم' }),
    deleteJournalEntry: () => observableOf({ message: 'تم' }),
    assignJudgers: () => observableOf({ message: 'تم' }),
    deleteApplication: () => observableOf({ message: 'تم' }),
    generateApplicationReportPDF: () => observableOf(new Blob()),
  };

  const authStub = {
    getCurrentUser: () => ({ role: 'admin' }),
    currentUser$: new Subject<any>(),
  };

  const fileStub = {
    downloadAttachment: () => observableOf(new Blob()),
    fetchAttachmentViewBlob: () => observableOf(new Blob()),
    parseBlobError: () => 'فشل',
  };

  const confirmationStub = {
    confirm: () => new Subject<boolean>(),
  };

  const authorStub = {
    getAuthors: () =>
      observableOf({ success: true, data: [], pagination: { pages: 1 } }),
  };

  // `NotificationService` بيجيب `ToastrService` اللي محتاج `TOAST_CONFIG`،
  // فالـspec بنوفّره stub بدل ما نستورد ToastrModule.
  const notificationStub = {
    showError: () => true,
    showSuccess: () => true,
    showWarning: () => true,
    showHttpError: () => true,
  };

  // `ngOnInit` بيقرأ `combineLatest([paramMap, queryParamMap])`، فمحتاجين
  // streams مش مجرد snapshot.
  const paramMap$ = new Subject<ParamMap>();
  const queryParamMap$ = new Subject<ParamMap>();

  beforeEach(async () => {
    updateReturn = observableOf({ application: {} });

    await TestBed.configureTestingModule({
      declarations: [ApplicationDetailsComponent],
      imports: [ReactiveFormsModule],
      providers: [
        { provide: ScientificPublishingService, useValue: publishingStub },
        { provide: AuthService, useValue: authStub },
        { provide: FileService, useValue: fileStub },
        { provide: ConfirmationService, useValue: confirmationStub },
        { provide: NotificationService, useValue: notificationStub },
        { provide: AuthorService, useValue: authorStub },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: paramMap$,
            queryParamMap: queryParamMap$,
          },
        },
        { provide: Router, useValue: { navigate: () => {} } },
      ],
    })
      .overrideComponent(ApplicationDetailsComponent, { set: { template: '', styles: [] } })
      .compileComponents();

    const fixture = TestBed.createComponent(ApplicationDetailsComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  const backendFieldError = (errorsByField: Record<string, string>, global?: string) =>
    throwError(() => ({ error: { errorsByField, global: global || undefined } }));

  /** طلب فيه بحثين، و نفتح مودال التعديل */
  const openEdit = () => {
    component.applicationId = 'a1';
    component.application = { _id: 'a1', status: 'pending' } as any;
    component.openEditModal();
  };

  describe('أخطاء الحقول من الـbackend', () => {
    beforeEach(() => {
      openEdit();
      // بحث واحد على الأقل
      if (component.journalsFormArray.length === 0) {
        component.journalsFormArray.push(
          (component as any).createJournalGroup({ researchTitle: 'عنوان' })
        );
      }
    });

    it('يوزّع خطأ عنوان البحث على البحث الصح بالـindex', () => {
      updateReturn = backendFieldError({
        [`${PREFIX}.0.researchTitle`]: 'عنوان البحث مطلوب',
      });

      component.saveEdit();

      expect(component.journalFieldError(0, 'researchTitle')).toBe('عنوان البحث مطلوب');
    });

    it('يفرّق بين بحثين في نفس الحقل', () => {
      const second = (component as any).createJournalGroup({ researchTitle: 'تاني' });
      component.journalsFormArray.push(second);

      updateReturn = backendFieldError({
        [`${PREFIX}.1.researchTitle`]: 'خطأ في البحث التاني',
      });

      component.saveEdit();

      expect(component.journalFieldError(0, 'researchTitle')).toBe('');
      expect(component.journalFieldError(1, 'researchTitle')).toBe('خطأ في البحث التاني');
    });

    it('يوزّع خطأ الدفعة على المسار المتداخل', () => {
      updateReturn = backendFieldError({
        [`${PREFIX}.0.financialDetails.payment.valueNumber`]: 'قيمة الدفع غير صحيحة',
      });

      component.saveEdit();

      expect(
        component.journalFieldError(0, 'paymentValueNumber')
      ).toBe('قيمة الدفع غير صحيحة');
    });

    it('يوزّع خطأ رقم الإيصال', () => {
      updateReturn = backendFieldError({
        [`${PREFIX}.0.financialDetails.payment.receiptNumber`]: 'رقم الإيصال مطلوب',
      });

      component.saveEdit();

      expect(component.journalFieldError(0, 'paymentReceiptNumber')).toBe('رقم الإيصال مطلوب');
    });

    it('يوزّع خطأ خطأ الدفعة (boolean)', () => {
      updateReturn = backendFieldError({
        [`${PREFIX}.0.financialDetails.isPaidByApplicant`]: 'قيمة غير صحيحة',
      });

      component.saveEdit();

      expect(component.journalFieldError(0, 'isPaidByApplicant')).toBe('قيمة غير صحيحة');
    });

    it('مابداخلش رسالة في الـbanner لما الخطأ كله على حقول', () => {
      updateReturn = backendFieldError({
        [`${PREFIX}.0.researchTitle`]: 'عنوان البحث مطلوب',
      });

      component.saveEdit();

      expect(component.editErrorMessage).toBe('');
    });

    it('يطلع رسالة الـgeneral في الـbanner مع أخطاء الحقول', () => {
      updateReturn = backendFieldError(
        { [`${PREFIX}.0.researchTitle`]: 'عنوان البحث مطلوب' },
        'بيانات الطلب ناقصة'
      );

      component.saveEdit();

      expect(component.editErrorMessage).toBe('بيانات الطلب ناقصة');
    });

    it('خطأ حقل مالوش input (مرفقات) بيوصل للـbanner', () => {
      // `attachments.declarationFile` مالوش control في الفورم.
      updateReturn = backendFieldError({
        [`${PREFIX}.0.attachments.declarationFile`]: 'إقرار الدفع مطلوب',
      });

      component.saveEdit();

      expect(component.editErrorMessage).toContain('إقرار الدفع مطلوب');
    });

    it('المسار الغريب (مش مربوط بفيورم) مايكسرش الحفظ', () => {
      updateReturn = backendFieldError({
        'someUnmappedTopLevelField': 'خطأ مش معروف',
      });

      component.saveEdit();

      expect(component.journalFieldError(0, 'researchTitle')).toBe('');
    });

    it('يمسح خطأ الحقل لما المستخدم يعدّله', () => {
      updateReturn = backendFieldError({
        [`${PREFIX}.0.researchTitle`]: 'عنوان البحث مطلوب',
      });
      component.saveEdit();
      expect(component.journalFieldError(0, 'researchTitle')).toBeTruthy();

      component.onJournalFieldInput(0, 'researchTitle');

      expect(component.journalFieldError(0, 'researchTitle')).toBe('');
    });

    it('hasJournalFieldError بيتحول true مع رسالة معروضة', () => {
      component.serverErrors.apply({
        error: { errorsByField: { [`${PREFIX}.0.journalTitle`]: 'عنوان المجلة مطلوب' } },
      });

      expect(component.hasJournalFieldError(0, 'journalTitle')).toBe(true);
      expect(component.hasJournalFieldError(0, 'researchTitle')).toBe(false);
    });

    it('بيلمس الـcontrol اللي عليه خطأ', () => {
      updateReturn = backendFieldError({
        [`${PREFIX}.0.researchTitle`]: 'عنوان البحث مطلوب',
      });

      component.saveEdit();

      const group = component.journalsFormArray.at(0) as any;
      expect(group.get('researchTitle').touched).toBe(true);
    });
  });

  describe('تنظيف الأخطاء', () => {
    beforeEach(() => {
      openEdit();
      component.serverErrors.apply({
        error: { errorsByField: { [`${PREFIX}.0.researchTitle`]: 'خطأ' } },
      });
    });

    it('بيمسح الأخطاء لما الـmodal يتقفل', () => {
      component.closeEditModal();

      expect(component.serverErrors.hasAny).toBe(false);
    });

    it('بيمسح الأخطاء لما الـmodal يتفتح', () => {
      component.closeEditModal();
      component.serverErrors.apply({
        error: { errorsByField: { [`${PREFIX}.0.researchTitle`]: 'خطأ' } },
      });

      component.openEditModal();

      expect(component.serverErrors.hasAny).toBe(false);
    });

    it('بيمسح الـbanner مع الأخطاء', () => {
      component.editErrorMessage = 'رسالة قديمة';

      component.closeEditModal();

      expect(component.editErrorMessage).toBeNull();
    });
  });
});
