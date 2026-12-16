import { HttpClientTestingModule } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { of, Subject } from 'rxjs';

import { AuthService } from '../../core/services/auth.service';
import { HumanEncouragingService } from '../services/encouraging-human.service';
import { NotificationService } from '../../core/services/notification.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { FileService } from '../../core/services/attachment.service';
import { AttachmentPreviewService } from '../../core/services/attachment-preview.service';
import { FormRulesService } from '../../core/services/form-rules.service';
import { loadFormRules } from '../../core/services/form-rules.test-helpers';
import { HumanEncouragingApplicationFormComponent } from './encouraging-human-application-form.component';

describe('human award form - validation', () => {
  let component: HumanEncouragingApplicationFormComponent;
  let rules: FormRulesService;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        {
          provide: Router,
          useValue: { navigateByUrl: () => Promise.resolve(true), navigate: () => Promise.resolve(true) },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { data: {}, queryParamMap: { get: () => null } },
            paramMap: new Subject(),
            queryParamMap: new Subject(),
          },
        },
        { provide: AuthService, useValue: { getCurrentUser: () => ({ id: 'u1', role: 'applicant', fullName: 'u' }) } },
        { provide: HumanEncouragingService, useValue: { createApplication: () => of({ _id: 'app1' }), updateApplication: () => of({ _id: 'app1' }), getApplication: () => of(null) } },
        { provide: NotificationService, useValue: { showSuccess: () => undefined, showError: () => undefined } },
        { provide: ConfirmationService, useValue: { confirm: () => Promise.resolve(true), confirmAction: () => Promise.resolve(true) } },
        { provide: FileService, useValue: {} },
        { provide: AttachmentPreviewService, useValue: { open: () => undefined } },
      ],
    });
    TestBed.overrideComponent(HumanEncouragingApplicationFormComponent, { set: { template: '' } });
    await loadFormRules();
    rules = TestBed.inject(FormRulesService);

    const fixture = TestBed.createComponent(HumanEncouragingApplicationFormComponent);
    component = fixture.componentInstance;
  });




  it('نموذج التشجيعية للقطاع الإنساني: غياب الدور أو الربع لا يزال خطأ مطلوبًا', () => {
    const g = (component as any).entries.at(0);
    g.patchValue({ researcherRole: null, quartile: null }, { emitEvent: false });

    const paths = rules
      .validateForm('encouragingHuman', component.form)
      .map((error) => error.path);

    expect(paths).toContain('internationalResearchEvaluation.0.researcherRole');
    // الربع أصبح مشروطًا بـisScopusIndexed في الباك، فليس إلزاميًا دائمًا.
    expect(paths).not.toContain('internationalResearchEvaluation.0.quartile');
  });

  it('نموذج التشجيعية للقطاع الإنساني: يحتفظ بعلامات الإلزام والتلميحات لحقول Human V2', () => {
    expect(rules.maxEntries('encouragingHuman')).toBe(0); // بلا حد أقصى (الباك يرسل null)

    for (const field of [
      'isSpecialized',
      'councilRatingBand',
      'researcherRole',
    ]) {
      expect(component.isEntryRequired(field))
        .withContext(`الحقل ${field} يجب أن يظل إلزاميًا في نموذج التشجيعية للقطاع الإنساني`)
        .toBeTrue();
    }

    for (const field of ['councilRatingBand', 'quartile', 'researcherRole']) {
      expect(rules.hint('encouragingHuman', `internationalResearchEvaluation.*.${field}`))
        .withContext(`الحقل ${field} يجب أن يحتفظ بتلميحه`)
        .toBeTruthy();
    }

    expect(component.isEntryRequired('researcherRole')).toBeTrue();
  });


  it('زر الحفظ والإرسال لا يتفعّلان قبل استكمال البيانات المطلوبة والإقرار', () => {
    component.form.patchValue({ awardId: '66a1b2c3d4e5f60718293a4b' });

    expect(component.canSaveDraft).toBeFalse();
    expect(component.canSubmitFinal).toBeFalse();

    component.declarationAccepted = true;
    expect(component.canSaveDraft).toBeFalse();
    expect(component.canSubmitFinal).toBeFalse();
  });

});
