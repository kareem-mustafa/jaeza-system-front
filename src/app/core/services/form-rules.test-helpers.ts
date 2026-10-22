import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { FormRulesService } from './form-rules.service';
import { FORM_RULES_FIXTURE } from './form-rules.fixture';
import { setGlobalErrorMessages } from '../utils/global-error-messages';

/**
 * بيملي `FormRulesService` بالقواعد الحقيقية من الباك (اللقطة في
 * `form-rules.fixture.ts`) — عشان اختبارات الـcomponents تشتغل بنفس
 * سلوك الإنتاج: الرسايل والهينتس بتيجي من قواعد الباك.
 *
 * لازم تناديها **قبل** `TestBed.createComponent(...)` لأن الـcomponents
 * بتبني الـform validators وقت الإنشاء.
 */
export const loadFormRules = async (): Promise<void> => {
  const rules = TestBed.inject(FormRulesService);
  const pending = rules.load();
  const httpMock = TestBed.inject(HttpTestingController);
  httpMock
    .expectOne((req) => req.url === `${environment.apiUrl}/config/form-rules`)
    .flush({ success: true, data: FORM_RULES_FIXTURE });
  await pending;
  // رسائل الأخطاء العامة كمان بتترد من نفس الـmetadata.
  setGlobalErrorMessages(FORM_RULES_FIXTURE.globalErrors);
};
