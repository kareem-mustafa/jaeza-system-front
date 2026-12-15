import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { AbstractControl, FormArray, FormGroup, ValidatorFn, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { setGlobalErrorMessages } from '../utils/global-error-messages';
import { getRetryAfterSeconds, isRateLimitedError } from '../utils/error-message';
import { unwrap } from '../utils/api-response';

export type FormKey =
  | 'scientificPublishing'
  | 'superiority'
  | 'superiorityHuman'
  | 'auth'
  | 'profile'
  | 'usersManagement'
  | 'awardManagement'
  | 'categoryManagement'
  | 'prizeManagement'
  | 'academicStructure'
  | 'authorManagement'
  | 'grievance'
  | 'judgeAssignment'
  | 'scientificPublishingJudgeAssignment'
  | 'applicationReview'
  | 'superiorityEvaluation'
  | 'appreciation'
  | 'appreciationHuman'
  | 'appreciationEvaluation'
  | 'appreciationHumanEvaluation'
  | 'encouraging'
  | 'encouragingHuman'
  | 'encouragingEvaluation';

/**
 * ✅ قواعد تعيين المحكّمين — من الباك.
 *
 * ⚠️ لكل نظام قواعده:
 *   • النشر العلمي (`scientificPublishingJudgeAssignment`) → محكّم واحد ثابت.
 *   • التفوق (`judgeAssignment`) → من 0 إلى 3 (المسموح أقل من 3).
 * والحوار (المودال) يقرأ النطاق من الـmetadata بدلًا من فرض "3 بالضبط".
 */
export interface JudgeAssignmentRules {
  /** الحد الأدنى المسموح (0 = مسموح ترك الطلب بدون محكّمين). */
  min: number;
  /** أقصى عدد مسموح. */
  max: number;
  /** العدد الموصى به (المستهدف) — يظهر في العدّاد. */
  recommended: number;
  /** رسالة خطأ عدد المحكّمين (من الباك إذا كان العدد محدّدًا، ومركّبة إذا كان نطاقًا). */
  countMessage: string;
  /** التلميح (من الباك). */
  hint: string;
  /** هل يجب أن يكون العدد بالضبط (الحد الأدنى = الحد الأقصى)؟ */
  get isExact(): boolean;
  /** هل العدد الحالي أقل من المستهدف؟ */
  isBelowRecommended(count: number): boolean;
}

export interface FieldRule {
  type?: string;
  label?: string;
  hint?: string;
  /** رسائل الخطأ الجاهزة من الباك (مطلوب / طويل / نمط...). */
  messages?: Record<string, string>;
  required?: boolean;
  requiredOnSubmit?: boolean;
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  integer?: boolean;
  allowedValues?: string[];
  format?: string;
  /** اسم النمط في `rules.patterns` (ليس الـregex نفسه — الـregex يأتي من الباك). */
  pattern?: string;
  minItems?: number;
  maxItems?: number;
  minItemsOnSubmit?: number;
  rule?: string;
  /** الحقل مطلوب فقط عندما يطابق حقل آخر قيمة/قيمًا معيّنة. */
  requiredWhen?: { field: string; value?: string; includes?: string | string[] };
  /** الحقل ظاهر دائمًا (مثل ملف الإثبات). */
  alwaysVisible?: boolean;
  fields?: Record<string, FieldRule>;
}

export interface FormRule {
  key: FormKey;
  title: string;
  maxEntries?: number;
  maxTotal?: number;
  groups?: { key: string; title: string; maxTotal: number }[];
  fields: Record<string, FieldRule>;
}

export interface FileRules {
  maxFileSize: number;
  maxFileSizeMb: number;
  allowedMimeTypes: string[];
  allowedExtensions: string[];
  hint: string;
}

export interface PatternRule {
  source: string;
  example: string;
  description: string;
}

export interface GlobalErrorRule {
  message: string;
  hint: string;
}

export interface FormRules {
  judgesCount: number;
  /** أقل عدد محكّمين مسموح في التوصية العامة (من الباك). */
  minJudgesCount: number;
  /** عدد المحكّمين في طلبات النشر العلمي (محكّم واحد ثابت). */
  scientificPublishingJudgesCount: number;
  maxScientificEntries: number;
  maxSuperiorityEntries: number;
  researchScoreMax?: number;
  researcherRoleScoreMax?: number;
  councilResearchScoreMax?: number;
  internationalResearchScoreMax?: number;
  passwordMinLength: number;
  passwordMaxBytes: number;
  patterns: Record<string, PatternRule>;
  file: FileRules;
  globalErrors: Record<string, GlobalErrorRule>;
  validationModes?: Record<string, ValidationModeRule>;
  judgeProgress?: JudgeProgressRules;
  communityActivityTitles: string[];
  administrativePositions: string[];
  administrativePositionParent: string;
  judgmentStatus?: JudgmentStatusRules;
  forms: Record<string, FormRule>;
}

/** وضع الفحص: مسودة (الصيغ فقط) أو تقديم (كل القواعد). */
export interface ValidationModeRule {
  key: string;
  label: string;
  description: string;
  requireRequiredFields: boolean;
  enforceFormats: boolean;
  enforceRanges: boolean;
  requireFiles: boolean;
}

/** حالات تقدّم المحكّم — من الباك (labels/colors/transitions). */
export interface JudgeProgressRules {
  statuses: Record<string, string>;
  values: string[];
  labels: Record<string, string>;
  colors: Record<string, string>;
  transitions: Record<
    string,
    { next: string[]; action: string; description: string; reversible: boolean }
  >;
}

/** حالات حكم المحكّم على الطلب — من الباك. */
export interface JudgmentStatusRules {
  statuses: Record<string, string>;
  values: string[];
  labels: Record<string, string>;
  colors: Record<string, string>;
  transitions: Record<
    string,
    { next: string[]; action: string; description: string; reversible: boolean }
  >;
}

export interface FormFieldError {
  key: string;
  path: string;
  label: string;
  message: string;
  hint: string;
  code?: string;
}

interface ApiResponse<T> {
  success: boolean;
  data: T;
}

/** قواعد فارغة لوقت ما الباك ما يردش — بتخلي الواجهة ما تكسرش. */
const EMPTY_RULES: FormRules = {
  judgesCount: 0,
  minJudgesCount: 0,
  scientificPublishingJudgesCount: 0,
  maxScientificEntries: 0,
  maxSuperiorityEntries: 0,
  researchScoreMax: 0,
  researcherRoleScoreMax: 0,
  councilResearchScoreMax: 0,
  internationalResearchScoreMax: 0,
  passwordMinLength: 0,
  passwordMaxBytes: 0,
  patterns: {},
  file: { maxFileSize: 0, maxFileSizeMb: 0, allowedMimeTypes: [], allowedExtensions: [], hint: '' },
  globalErrors: {},
  communityActivityTitles: [],
  administrativePositions: [],
  administrativePositionParent: '',
  forms: {},
};

/**
 * مصدر قواعد الفورمات في الفرونت: يقرأها من الباك مرة واحدة
 * (GET /api/config/form-rules) وبعدها كل الفاليديشن والهينتس والرسائل
 * بتتبني منها.
 * يُمنع أي شخص/رسالة/قيد مكتوب يدويًا في أي component.
 */
@Injectable({ providedIn: 'root' })
export class FormRulesService {
  private readonly URL = `${environment.apiUrl}/config/form-rules`;
  private data: FormRules | null = null;
  private loading: Promise<FormRules> | null = null;
  private readonly patternCache = new Map<string, RegExp>();

  constructor(private http: HttpClient) {}

  get rules(): FormRules {
    if (!this.data) {
      throw new Error('FormRulesService: القواعد لم تُحمّل بعد — نادِ load() أولًا.');
    }
    return this.data;
  }

  /** نفس القواعد من دون رمي خطأ إذا لم يكن الباك قد رد بعد. */
  get safeRules(): FormRules {
    return this.data ?? EMPTY_RULES;
  }

  get isLoaded(): boolean {
    return !!this.data;
  }

  get judgesCount(): number {
    return this.safeRules.judgesCount;
  }

  /** عدد المحكّمين المطلوب في طلبات النشر العلمي — من الباك (محكّم واحد). */
  get scientificPublishingJudgesCount(): number {
    return this.safeRules.scientificPublishingJudgesCount;
  }

  /** أقل عدد محكّمين مسموح (التفوق) — من الباك. */
  get minJudgesCount(): number {
    return this.safeRules.minJudgesCount;
  }

  /**
   * ✅ قواعد تعيين المحكّمين لنظام معيّن — من الـmetadata الخاصة بالباك.
   *
   * لكل نظام قسم مختلف في `forms`:
   *   • النشر العلمي → `scientificPublishingJudgeAssignment` (محكّم واحد).
   *   • التفوق       → `judgeAssignment` (من 0 إلى 3 — أقل من 3 مسموح).
   *
   * ⚠️ هذه الأرقام تأتي من `/api/config/form-rules`، فلا يوجد رقم مكتوب يدويًا
   *    في الواجهة — إذا غيّر الباك النطاق فتتحدّث الواجهة تلقائيًا.
   */
  judgeAssignmentRules(
    scope: 'scientificPublishing' | 'superiority' | 'appreciation' | 'encouraging'
  ): JudgeAssignmentRules {
    const key: FormKey =
      scope === 'scientificPublishing'
        ? 'scientificPublishingJudgeAssignment'
        : 'judgeAssignment';

    const rule = this.field(key, 'judgeIds');
    const recommended =
      scope === 'scientificPublishing'
        ? this.scientificPublishingJudgesCount
        : this.judgesCount;

    // ✅ الحد الأدنى: للنشر العلمي من القاعدة الخاصة بالقسم نفسه (محكّم واحد)،
    //    وللتفوق من `minJudgesCount` الخاصة بالباك (1 على الأقل — أقل من 3 مسموح).
    const min =
      scope === 'scientificPublishing'
        ? rule?.minItems ?? 0
        : this.minJudgesCount || rule?.minItems || 0;
    const max = rule?.maxItems ?? recommended;

    // ✅ العدد محدّد (الحد الأدنى = الحد الأقصى) → رسالة الباك جاهزة.
    //    عدد نطاقي (أقل من 3 مسموح مثلًا) → نركّب الرسالة من الأرقام نفسها.
    const countMessage =
      min === max
        ? this.message(key, 'judgeIds', 'exactCount')
        : `قائمة المحكّمين: يلزم من ${min} إلى ${max} محكّم`;

    const self = {
      min,
      max,
      recommended,
      countMessage,
      hint: this.hint(key, 'judgeIds'),
      get isExact(): boolean {
        return self.min === self.max;
      },
      isBelowRecommended(count: number): boolean {
        return count < recommended;
      },
    };

    return self;
  }

  get fileRules(): FileRules {
    return this.safeRules.file;
  }

  get researchScoreMax(): number {
    return this.safeRules.researchScoreMax || 0;
  }

  get researcherRoleScoreMax(): number {
    return this.safeRules.researcherRoleScoreMax || 0;
  }

  get councilResearchScoreMax(): number {
    return this.safeRules.councilResearchScoreMax || 0;
  }

  get internationalResearchScoreMax(): number {
    return this.safeRules.internationalResearchScoreMax || 0;
  }

  get maxFileSize(): number {
    return this.safeRules.file.maxFileSize;
  }

  get maxFileSizeMb(): number {
    return this.safeRules.file.maxFileSizeMb;
  }

  get allowedMimeTypes(): string[] {
    return this.safeRules.file.allowedMimeTypes;
  }

  get allowedExtensions(): string[] {
    return this.safeRules.file.allowedExtensions;
  }

  /** أنواع الأنشطة المجتمعية — من الباك. */
  get communityActivityTitles(): string[] {
    return this.safeRules.communityActivityTitles ?? [];
  }

  /** أنواع المناصب الإدارية (القائمة الثانية) — من الباك. */
  get administrativePositions(): string[] {
    return this.safeRules.administrativePositions ?? [];
  }

  /** نوع النشاط الذي يوجب اختيار منصب منه — من الباك. */
  get administrativePositionParent(): string {
    return this.safeRules.administrativePositionParent ?? '';
  }

  /** أوضاع الفحص (مسودة / تقديم) — من الباك. */
  get validationModes(): Record<string, ValidationModeRule> {
    return this.safeRules.validationModes ?? {};
  }

  /** حالات تقدّم المحكّم (تسميات + ألوان + انتقالات) — من الباك. */
  get judgeProgress(): JudgeProgressRules | undefined {
    return this.safeRules.judgeProgress;
  }

  /** تسمية حالة تقدّم المحكّم — من الباك. */
  judgeProgressLabel(status: string | null | undefined): string {
    if (!status) return '';
    return this.judgeProgress?.labels?.[status] ?? status;
  }

  /** لون حالة تقدّم المحكّم — من الباك. */
  judgeProgressColor(status: string | null | undefined): string {
    if (!status) return 'gray';
    return this.judgeProgress?.colors?.[status] ?? 'gray';
  }

  /** الانتقال المسموح من حالة تقدّم المحكّم — من الباك. */
  judgeProgressTransition(status: string | null | undefined) {
    if (!status) return undefined;
    return this.judgeProgress?.transitions?.[status];
  }

  /** حالات حكم المحكّم — من الباك. */
  get judgmentStatus(): JudgmentStatusRules | undefined {
    return this.safeRules.judgmentStatus;
  }

  /** تسمية حالة الحكم — من الباك. */
  judgmentStatusLabel(status: string | null | undefined): string {
    if (!status) return '';
    return this.judgmentStatus?.labels?.[status] ?? status;
  }

  /** لون حالة الحكم — من الباك. */
  judgmentStatusColor(status: string | null | undefined): string {
    if (!status) return 'gray';
    return this.judgmentStatus?.colors?.[status] ?? 'gray';
  }

  /** الانتقالات حالة الحكم — من الباك. */
  judgmentStatusTransition(status: string | null | undefined) {
    if (!status) return undefined;
    return this.judgmentStatus?.transitions?.[status];
  }

  form(key: FormKey): FormRule | undefined {
    return this.safeRules.forms[key];
  }

  maxEntries(key: FormKey): number {
    return this.form(key)?.maxEntries ?? 0;
  }

  /** أقل عدد عناصر مطلوب عند التقديم (للمصفوفات). */
  minEntries(key: FormKey, path: string): number {
    return this.field(key, path)?.minItemsOnSubmit ?? 1;
  }

  /**
   * الـregex من الباك (patterns[name].source) — لا يوجد regex مكتوب في الواجهة.
   */
  regex(name: string): RegExp | null {
    if (!name) return null;
    const cached = this.patternCache.get(name);
    if (cached) return cached;
    const pattern = this.safeRules.patterns[name];
    if (!pattern?.source) return null;
    let compiled: RegExp;
    try {
      compiled = new RegExp(pattern.source);
    } catch {
      return null;
    }
    this.patternCache.set(name, compiled);
    return compiled;
  }

  /**
   * قيود Angular المكافئة لقاعدة الباك. القيود «المطلوبة عند التقديم فقط»
   * لا تُوضع على الـcontrol حتى لا تمنع حفظ المسودة — وتُفحص في validateForm.
   */
  validators(key: FormKey, path: string): ValidatorFn[] {
    const rule = this.field(key, path);
    if (!rule) return [];
    const validators: ValidatorFn[] = [];

    if (rule.required) validators.push(Validators.required);
    if (rule.minLength !== undefined) validators.push(Validators.minLength(rule.minLength));
    if (rule.maxLength !== undefined) validators.push(Validators.maxLength(rule.maxLength));
    if (rule.min !== undefined) validators.push(Validators.min(rule.min));
    if (rule.max !== undefined) validators.push(Validators.max(rule.max));

    if (rule.integer) {
      const integer = this.regex('integer');
      if (integer) validators.push(Validators.pattern(integer));
    }

    if (rule.pattern) {
      const pattern = this.regex(rule.pattern);
      if (pattern) validators.push(Validators.pattern(pattern));
    }

    if (rule.format === 'url') {
      const url = this.regex('httpUrl');
      if (url) validators.push(Validators.pattern(url));
    }

    if (rule.format === 'YYYY-MM-DD') {
      const date = this.regex('isoDate');
      if (date) validators.push(Validators.pattern(date));
    }

    if (rule.allowedValues?.length) {
      const allowed = rule.allowedValues;
      validators.push((control: AbstractControl) =>
        control.value == null || control.value === '' || allowed.includes(control.value)
          ? null
          : { allowedValues: true }
      );
    }

    return validators;
  }

  /**
   * رسالة الخطأ كما كتبها الباك (من `rule.messages`).
   * `kind` هو نوع الخطأ: required | minLength | maxLength | min | max |
   * pattern | allowedValues | format | type | integer | pageRange | passwordMatch.
   */
  message(key: FormKey, path: string, kind: string): string {
    const messages = this.field(key, path)?.messages;
    if (!messages) return '';
    if (messages[kind]) return messages[kind];
    // بديل منطقي: في حالة الطلب نوع format و messages فيها format فقط.
    return messages[kind === 'pattern' ? 'format' : kind] ?? '';
  }

  /** هينت الحقل من الباك — بيتعرض تحت الحقل. */
  hint(key: FormKey, path: string): string {
    return this.field(key, path)?.hint || '';
  }

  /** تسمية الحقل من الباك. */
  label(key: FormKey, path: string): string {
    return this.field(key, path)?.label || path;
  }

  isRequired(key: FormKey, path: string): boolean {
    const rule = this.field(key, path);
    return !!(rule?.required || rule?.requiredOnSubmit);
  }

  /**
   * رسالة الخطأ العامة (403 / 404 / 500 / شبكة) من الباك.
   */
  globalError(code: string): GlobalErrorRule | undefined {
    return this.safeRules.globalErrors[code];
  }

  /**
   * يحوّل خطأ Angular (أو خطأ مخصص) لرسالة من الباك.
   *
   * @param errorKey مفتاح الخطأ في `control.errors` (required / maxlength / invalidPageRange ...)
   */
  errorMessage(
    key: FormKey,
    path: string,
    errorKey: string,
    errorValue?: unknown
  ): string {
    const rule = this.field(key, path);
    const messages = rule?.messages ?? {};
    const direct = this.message(key, path, errorKey);
    if (direct) return direct;

    switch (errorKey) {
      case 'required':
        return messages['required'] ?? '';
      case 'minlength':
        return messages['minLength'] ?? '';
      case 'maxlength':
        return messages['maxLength'] ?? '';
      case 'min':
        return messages['min'] ?? '';
      case 'max':
        return messages['max'] ?? '';
      case 'email':
        return messages['pattern'] ?? messages['type'] ?? '';
      case 'pattern':
        return messages['pattern'] ?? messages['format'] ?? messages['type'] ?? '';
      case 'allowedValues':
        return messages['allowedValues'] ?? '';
      case 'invalidHttpUrl':
        return messages['format'] ?? messages['pattern'] ?? '';
      case 'invalidPageRange':
        return messages['pageRange'] ?? '';
      case 'duplicateAuthors':
        return messages['duplicate'] ?? '';
      case 'mismatch':
        return messages['passwordMatch'] ?? '';
      case 'numeric':
        return messages['type'] ?? '';
      case 'maxAuthors':
        return messages['maxItems'] ?? '';
      default:
        break;
    }

    // خطأ مخصص يحمل رسالة جاهزة داخل مساره (مثل { numeric: '...' })
    if (typeof errorValue === 'string' && errorValue.trim()) return errorValue;
    if (errorValue && typeof errorValue === 'object') {
      const value = errorValue as Record<string, unknown>;
      if (typeof value['message'] === 'string') return value['message'];
    }
    return '';
  }

  load(): Promise<FormRules> {
    if (this.data) return Promise.resolve(this.data);
    if (!this.loading) {
      const attempt = (retried: boolean): Promise<FormRules> =>
        firstValueFrom(this.http.get<ApiResponse<FormRules>>(this.URL))
          .then((res) => {
            this.data = unwrap(res, 'قواعد الفورمات');
            // ✅ رسائل الأخطاء العامة (403/404/500/شبكة) من الباك
            setGlobalErrorMessages(this.data?.globalErrors);
            this.loading = null;
            return this.data;
          })
          .catch((err) => {
            // 429: ننتظر قيمة Retry-After (الهيدر أو جسم الرد) كاملة قبل إعادة
            // المحاولة مرة واحدة — بدل إعادة محاولة فورية تصطدم بالحد نفسه.
            if (!retried && isRateLimitedError(err)) {
              const waitSeconds = getRetryAfterSeconds(err);
              if (waitSeconds > 0) {
                return new Promise<FormRules>((resolve, reject) => {
                  setTimeout(() => {
                    attempt(true).then(resolve, reject);
                  }, waitSeconds * 1000);
                });
              }
            }
            this.loading = null;
            throw err;
          });

      this.loading = attempt(false).catch((err) => {
        this.loading = null;
        throw err;
      });
    }
    return this.loading;
  }

  /** يعيد قاعدة الحقل من المسار (يتعامل مع `*` والفهارس الرقمية). */
  field(key: FormKey, path: string): FieldRule | undefined {
    const form = this.form(key);
    if (!form) return undefined;
    const normalized = this.normalize(path);
    const direct = form.fields[normalized];
    if (direct) return direct;

    const segments = normalized.split('.');
    for (let i = segments.length - 1; i > 0; i--) {
      const prefix = segments.slice(0, i).join('.');
      const parent = form.fields[prefix];
      if (!parent?.fields) continue;
      let node: FieldRule | undefined = parent;
      for (const part of segments.slice(i)) {
        node = node?.fields?.[part];
        if (!node) break;
      }
      if (node) return node;
    }

    // بحث احتياطي داخل أي كائن متداخل
    for (const rule of Object.values(form.fields)) {
      const found = this.findNested(rule, segments[segments.length - 1]);
      if (found) return found;
    }
    return undefined;
  }

  /** يتحقق من ملف بحدود الباك. */
  validateFile(file: File | null): { valid: boolean; error?: string; hint?: string } {
    if (!file) return { valid: false, error: '', hint: '' };
    const { maxFileSizeMb, allowedMimeTypes, allowedExtensions, hint } = this.fileRules;
    if (!maxFileSizeMb) return { valid: true };
    if (file.size > this.maxFileSize) {
      return {
        valid: false,
        error: '',
        hint: `حجم الملف أكبر من ${maxFileSizeMb} ميجابايت`,
      };
    }
    const name = String(file.name || '').toLowerCase();
    const extensionOk = allowedExtensions.some((ext) => name.endsWith(ext));
    if (!allowedMimeTypes.includes(file.type) && !extensionOk) {
      return { valid: false, error: '', hint };
    }
    return { valid: true };
  }

  /**
   * فحص الفورم بقواعد الباك نفسها (قبل الإرسال) ويعيد كل الأخطاء مرة واحدة.
   * roots تخبر الـservice باسم الجذر في الفورم إذا كان مختلفًا عن اسم الـAPI.
   * mode = draft يتجاهل الحقول المطلوبة الفارغة (الصيغ فقط) حسب validationModes.
   */
  validateForm(
    key: FormKey,
    form: FormGroup,
    roots: Record<string, string> = {},
    mode: 'draft' | 'submit' = 'submit'
  ): FormFieldError[] {
    const formRule = this.form(key);
    if (!formRule) return [];
    const modeRules = this.validationModes[mode];
    const requireRequiredFields = modeRules
      ? modeRules.requireRequiredFields
      : mode === 'submit';
    const enforceFormats = modeRules?.enforceFormats ?? true;
    const enforceRanges = modeRules?.enforceRanges ?? true;
    const out: FormFieldError[] = [];

    const requiredWhenErrors = this.collectRequiredWhenErrors(
      formRule.fields,
      form,
      key,
      requireRequiredFields,
      roots
    );

    // القواعد قد تكون مسطّحة (config/formRules.js) أو متداخلة داخل `fields`
    // (ملفات الجوائز القديمة)، فنمرّ على الشجرة كلها بنفس المنطق.
    const visit = (fields: Record<string, FieldRule>, base: string): void => {
      for (const [name, rule] of Object.entries(fields)) {
        const template = base ? `${base}.${name}` : name;
        const paths = this.concretePaths(form, template, roots);

        if (paths.length === 0) {
          const control = form.get(this.mapRoot(template.split('.')[0], roots));
          if (
            requireRequiredFields &&
            rule.type === 'array' &&
            rule.minItemsOnSubmit
          ) {
            out.push({
              key: this.keyOf(form, template, roots),
              path: template,
              label: rule.label || template,
              message: rule.messages?.['minItems'] || `${rule.label || template} مطلوب`,
              hint: rule.hint || '',
            });
          } else if (requireRequiredFields && rule.required && !control) {
            out.push({
              key: this.keyOf(form, template, roots),
              path: template,
              label: rule.label || template,
              message: rule.messages?.['required'] || `${rule.label || template} مطلوب`,
              hint: rule.hint || '',
            });
          }
        } else {
          for (const concrete of paths) {
            const control = form.get(concrete.key);
            const error = this.checkControl(
              control,
              rule,
              concrete.path,
              form,
              key,
              requireRequiredFields,
              enforceFormats,
              enforceRanges
            );
            if (error) out.push({ ...error, key: concrete.key });
          }
        }

        if (rule.fields) {
          visit(
            rule.fields,
            rule.type === 'array' ? `${template}.*` : template
          );
        }
      }
    };

    visit(formRule.fields, '');

    for (const error of requiredWhenErrors) {
      if (!out.some((item) => item.key === error.key)) out.push(error);
    }

    return out;
  }

  /**
   * قواعد `requiredWhen` متداخلة داخل كائنات/مصفوفات ولا تظهر في
   * `formRule.fields` كمسارات مسطّحة، لذا نلف على الشجرة كلها ونقيّم الشرط
   * على الـcontrol الفعلي.
   */
  private collectRequiredWhenErrors(
    fields: Record<string, FieldRule>,
    form: FormGroup,
    key: FormKey,
    requireRequiredFields: boolean,
    roots: Record<string, string>
  ): FormFieldError[] {
    const out: FormFieldError[] = [];

    const visit = (nodeFields: Record<string, FieldRule>, base: string): void => {
      for (const [name, rule] of Object.entries(nodeFields || {})) {
        const template = base ? `${base}.${name}` : name;

        if (rule.requiredWhen) {
          const concrete = this.concretePaths(form, template, roots);
          for (const item of concrete) {
            const control = form.get(item.key);
            if (!control) continue;
            if (!this.requiredWhenMatches(control, rule, form)) continue;
            if (!requireRequiredFields || !this.isEmpty(control.value)) continue;

            out.push({
              key: item.key,
              path: item.path,
              label: rule.label || this.labelFromPath(item.path),
              message:
                rule.messages?.['required'] ||
                this.errorMessage(key, item.path, 'required'),
              hint: rule.hint || '',
            });
          }
        }

        if (rule.fields) {
          visit(rule.fields, rule.type === 'array' ? `${template}.*` : template);
        }
      }
    };

    visit(fields, '');
    return out;
  }

  /**
   * شرط الإلزام الديناميكي: الحقل مطلوب فقط إذا كان الحقل الشقيق/المسار المحدد
   * في `requiredWhen.field` يطابق `requiredWhen.value` أو يحتوي إحدى قيم
   * `requiredWhen.includes` (الباك يرسل `includes` لحقول الاختيار المتعدد).
   */
  private requiredWhenMatches(
    control: AbstractControl | null,
    rule: FieldRule,
    form: FormGroup
  ): boolean {
    const condition = rule.requiredWhen;
    if (!condition?.field) return false;

    const sibling = control?.parent?.get(condition.field);
    const target = sibling || form.get(condition.field);
    if (!target) return false;

    const actual = target.value;

    if (condition.includes !== undefined) {
      const wanted = Array.isArray(condition.includes)
        ? condition.includes
        : [condition.includes];
      const values = Array.isArray(actual) ? actual : [actual];
      return wanted.some((item) =>
        values.some((value) => String(value ?? '') === String(item))
      );
    }

    return String(actual ?? '') === String(condition.value ?? '');
  }

  private checkControl(
    control: AbstractControl | null,
    rule: FieldRule,
    apiPath: string,
    form: FormGroup,
    key: FormKey,
    requireRequiredFields: boolean,
    enforceFormats: boolean,
    enforceRanges: boolean
  ): FormFieldError | null {
    const label = rule.label || this.labelFromPath(apiPath);
    const hint = rule.hint || '';
    const required = !!(
      rule.required ||
      rule.requiredOnSubmit ||
      this.requiredWhenMatches(control, rule, form)
    );
    const value = control?.value;
    const message = (kind: string) =>
      rule.messages?.[kind] || this.errorMessage(key, apiPath, kind);

    if (!control) {
      return required && requireRequiredFields
        ? { key: '', path: apiPath, label, message: message('required'), hint }
        : null;
    }

    if (required && requireRequiredFields && this.isEmpty(value)) {
      return { key: '', path: apiPath, label, message: message('required'), hint };
    }

    if (rule.type === 'array') {
      const length = Array.isArray(value) ? value.length : 0;
      if (required && requireRequiredFields && length === 0) {
        return { key: '', path: apiPath, label, message: message('required'), hint };
      }
      if (
        requireRequiredFields &&
        rule.minItemsOnSubmit &&
        length < rule.minItemsOnSubmit
      ) {
        return { key: '', path: apiPath, label, message: message('minItems'), hint };
      }
      if (rule.maxItems && length > rule.maxItems) {
        return { key: '', path: apiPath, label, message: message('maxItems'), hint };
      }
      return null;
    }

    if (this.isEmpty(value)) return null;

    const text = String(value ?? '').trim();

    if (enforceFormats && rule.maxLength && text.length > rule.maxLength) {
      return { key: '', path: apiPath, label, message: message('maxLength'), hint };
    }
    if (enforceFormats && rule.minLength && text.length < rule.minLength) {
      return { key: '', path: apiPath, label, message: message('minLength'), hint };
    }

    if (rule.type === 'number') {
      const num = Number(value);
      if (enforceFormats && Number.isNaN(num)) {
        return { key: '', path: apiPath, label, message: message('type'), hint };
      }
      if (enforceFormats && rule.integer && !Number.isInteger(num)) {
        return { key: '', path: apiPath, label, message: message('integer'), hint };
      }
      if (enforceRanges && rule.min !== undefined && num < rule.min) {
        return { key: '', path: apiPath, label, message: message('min'), hint };
      }
      if (enforceRanges && rule.max !== undefined && num > rule.max) {
        return { key: '', path: apiPath, label, message: message('max'), hint };
      }
    }

    if (enforceFormats && rule.pattern) {
      const pattern = this.regex(rule.pattern);
      if (pattern && !pattern.test(text)) {
        return { key: '', path: apiPath, label, message: message('pattern'), hint };
      }
    }

    if (
      enforceFormats &&
      rule.allowedValues?.length &&
      !rule.allowedValues.includes(text)
    ) {
      return { key: '', path: apiPath, label, message: message('allowedValues'), hint };
    }

    if (enforceFormats && rule.format === 'url' && !/^https?:\/\//i.test(text)) {
      return { key: '', path: apiPath, label, message: message('format'), hint };
    }

    if (enforceFormats && rule.format === 'YYYY-MM-DD' && !this.isValidDate(value)) {
      return { key: '', path: apiPath, label, message: message('format'), hint };
    }

    if (enforceFormats && rule.type === 'objectId' && !/^[0-9a-f]{24}$/i.test(text)) {
      return { key: '', path: apiPath, label, message: message('type'), hint };
    }

    if (enforceRanges && rule.rule === 'pageRange') {
      const from = form.get(this.siblingPath(apiPath, 'pageCountFrom'))?.value;
      const to = form.get(this.siblingPath(apiPath, 'pageCountTo'))?.value;
      const fromText = String(from ?? '').trim();
      const toText = String(to ?? '').trim();
      if (/^\d+$/.test(fromText) && /^\d+$/.test(toText) && Number(fromText) > Number(toText)) {
        return { key: '', path: apiPath, label, message: message('pageRange'), hint };
      }
    }

    return null;
  }

  /** يحوّل مسار API إلى مفاتيح فعلية داخل الفورم (مع الفهارس). */
  private concretePaths(
    form: FormGroup,
    template: string,
    roots: Record<string, string>
  ): Array<{ key: string; path: string }> {
    const segments = template.split('.');
    const star = segments.indexOf('*');

    if (star === -1) {
      const key = segments
        .map((part, index) => (index === 0 ? this.mapRoot(part, roots) : part))
        .join('.');
      return form.get(key) || form.get(this.mapRoot(segments[0], roots))
        ? [{ key, path: template }]
        : [];
    }

    const rootPath = segments.slice(0, star).join('.');
    const rootKey = this.mapRoot(rootPath, roots);
    const array = form.get(rootKey);
    if (!(array instanceof FormArray)) return [];

    const rest = segments.slice(star + 1);
    return array.controls.map((_, index) => {
      const key = [rootKey, index, ...rest].join('.');
      return { key, path: [rootPath, index, ...rest].join('.') };
    });
  }

  private mapRoot(root: string, roots: Record<string, string>): string {
    return roots[root] || root;
  }

  private keyOf(form: FormGroup, template: string, roots: Record<string, string>): string {
    const segments = template.split('.');
    const star = segments.indexOf('*');
    if (star === -1) {
      return segments
        .map((part, index) => (index === 0 ? this.mapRoot(part, roots) : part))
        .join('.');
    }
    return [
      this.mapRoot(segments.slice(0, star).join('.'), roots),
      0,
      ...segments.slice(star + 1),
    ].join('.');
  }

  private normalize(path: string): string {
    return path
      .split('.')
      .map((part) => (/^\d+$/.test(part) ? '*' : part))
      .join('.');
  }

  private findNested(rule: FieldRule, name: string): FieldRule | undefined {
    if (!rule.fields) return undefined;
    if (rule.fields[name]) return rule.fields[name];
    for (const child of Object.values(rule.fields)) {
      const found = this.findNested(child, name);
      if (found) return found;
    }
    return undefined;
  }

  private labelFromPath(path: string): string {
    const parts = path.split('.');
    return parts[parts.length - 1] || path;
  }

  private isEmpty(value: unknown): boolean {
    if (value === null || value === undefined) return true;
    if (typeof value === 'string') return value.trim() === '';
    if (Array.isArray(value)) return value.length === 0;
    return false;
  }

  private isValidDate(value: unknown): boolean {
    if (value instanceof Date) return !Number.isNaN(value.getTime());
    const text = String(value ?? '').trim();
    if (!text) return false;
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
    if (!match) return false;
    const [year, month, day] = match.slice(1).map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  }

  private siblingPath(path: string, sibling: string): string {
    const parts = path.split('.');
    parts[parts.length - 1] = sibling;
    return parts.join('.');
  }
}
