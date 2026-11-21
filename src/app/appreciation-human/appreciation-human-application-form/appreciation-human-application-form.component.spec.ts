import { HttpClientTestingModule } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { of, Subject } from 'rxjs';

import { AuthService } from '../../core/services/auth.service';
import { HumanAppreciationService } from '../services/appreciation-human.service';
import { NotificationService } from '../../core/services/notification.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { FileService } from '../../core/services/attachment.service';
import { AttachmentPreviewService } from '../../core/services/attachment-preview.service';
import { FormRulesService } from '../../core/services/form-rules.service';
import { loadFormRules } from '../../core/services/form-rules.test-helpers';
import { HumanAppreciationApplicationFormComponent } from './appreciation-human-application-form.component';

describe('human award form - conditional researchAuthors', () => {
  let component: HumanAppreciationApplicationFormComponent;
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
        { provide: HumanAppreciationService, useValue: { createApplication: () => of({ _id: 'app1' }), updateApplication: () => of({ _id: 'app1' }), getApplication: () => of(null) } },
        { provide: NotificationService, useValue: { showSuccess: () => undefined, showError: () => undefined } },
        { provide: ConfirmationService, useValue: { confirm: () => Promise.resolve(true), confirmAction: () => Promise.resolve(true) } },
        { provide: FileService, useValue: {} },
        { provide: AttachmentPreviewService, useValue: { open: () => undefined } },
      ],
    });
    TestBed.overrideComponent(HumanAppreciationApplicationFormComponent, { set: { template: '' } });
    await loadFormRules();
    rules = TestBed.inject(FormRulesService);

    const fixture = TestBed.createComponent(HumanAppreciationApplicationFormComponent);
    component = fixture.componentInstance;
  });

  it('وحيد without authors => valid', () => {
    const g = (component as any).entries.at(0);
    g.patchValue({ researcherRole: 'وحيد', researchAuthors: [] }, { emitEvent: false });
    const errors = (component as any).validateHumanForm('submit') as { path: string }[];
    const paths = errors.map((e) => e.path);
    expect(paths).not.toContain('internationalResearchEvaluation.0.researchAuthors');
  });

  it('مراسل without authors => invalid', () => {
    const g = (component as any).entries.at(0);
    g.patchValue({ researcherRole: 'مراسل', researchAuthors: [] }, { emitEvent: false });
    const errors = (component as any).validateHumanForm('submit') as { path: string }[];
    const paths = errors.map((e) => e.path);
    expect(paths).toContain('internationalResearchEvaluation.0.researchAuthors');
  });

  it('مراسل with author => valid', () => {
    const g = (component as any).entries.at(0);
    g.patchValue({ researcherRole: 'مراسل', researchAuthors: ['author1'] }, { emitEvent: false });
    const errors = (component as any).validateHumanForm('submit') as { path: string }[];
    const paths = errors.map((e) => e.path);
    expect(paths).not.toContain('internationalResearchEvaluation.0.researchAuthors');
  });

  it('نموذج التقديرية للقطاع الإنساني: غياب الدور أو الربع لا يزال خطأ مطلوبًا', () => {
    const g = (component as any).entries.at(0);
    g.patchValue({ researcherRole: null, quartile: null }, { emitEvent: false });

    const paths = rules
      .validateForm('appreciationHuman', component.form)
      .map((error) => error.path);

    expect(paths).toContain('internationalResearchEvaluation.0.researcherRole');
    expect(paths).toContain('internationalResearchEvaluation.0.quartile');
  });

  it('نموذج التقديرية للقطاع الإنساني: يحتفظ بعلامات الإلزام والتلميحات لحقول Human V2', () => {
    expect(rules.maxEntries('appreciationHuman')).toBe(0); // بلا حد أقصى (الباك يرسل null)

    for (const field of [
      'isSpecialized',
      'councilRatingBand',
      'quartile',
      'researcherRole',
    ]) {
      expect(component.isEntryRequired(field))
        .withContext(`الحقل ${field} يجب أن يظل إلزاميًا في نموذج التقديرية للقطاع الإنساني`)
        .toBeTrue();
    }

    for (const field of ['councilRatingBand', 'quartile', 'researcherRole']) {
      expect(rules.hint('appreciationHuman', `internationalResearchEvaluation.*.${field}`))
        .withContext(`الحقل ${field} يجب أن يحتفظ بتلميحه`)
        .toBeTruthy();
    }

    const g = (component as any).entries.at(0);
    g.patchValue({ researcherRole: null, quartile: null }, { emitEvent: false });
    expect(g.get('researcherRole').hasError('required')).toBeTrue();
    expect(g.get('quartile').hasError('required')).toBeTrue();
  });

  it('لا يُدخل صف مقدّم الطلب في قيمة المؤلفين عند إعادة فتح الطلب', () => {
    const APPLICANT = 'aaaaaaaaaaaaaaaaaaaaaaaa';
    const OTHER = 'bbbbbbbbbbbbbbbbbbbbbbbb';
    (component as any).applicantAuthor = {
      _id: APPLICANT,
      nameAr: 'Applicant',
      nameEn: 'Applicant',
    };

    const group = (component as any).buildEntryGroupFromModel({
      researchTitle: 'title',
      researchAuthors: [
        { _id: APPLICANT, isApplicant: true, nameAr: 'Applicant' },
        { _id: OTHER, nameAr: 'Other' },
        APPLICANT,
      ],
    });

    expect(group.get('researchAuthors')?.value).toEqual([OTHER]);
  });

  it('لا يُرسل معرّف مقدّم الطلب ضمن researchAuthors في الـpayload', () => {
    const APPLICANT = 'aaaaaaaaaaaaaaaaaaaaaaaa';
    const OTHER = 'bbbbbbbbbbbbbbbbbbbbbbbb';
    (component as any).applicantAuthor = {
      _id: APPLICANT,
      nameAr: 'Applicant',
      nameEn: 'Applicant',
    };

    const entry = (component as any).entries.at(0);
    entry.patchValue(
      { researchAuthors: [APPLICANT, OTHER] },
      { emitEvent: false },
    );

    const fd = (component as any).buildFormData() as FormData;
    const sentAuthors = fd.getAll('internationalResearchEvaluation[0][researchAuthors][0]');

    expect(sentAuthors).toEqual([OTHER]);
    expect(fd.getAll('internationalResearchEvaluation[0][researchAuthors][1]')).toEqual([]);

    const allValues: string[] = [];
    fd.forEach((value) => allValues.push(String(value)));
    expect(allValues).not.toContain(APPLICANT);
  });
});
