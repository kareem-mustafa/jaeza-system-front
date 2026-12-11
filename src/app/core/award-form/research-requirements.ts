import { FormArray, FormGroup } from '@angular/forms';
import { FormFieldError } from '../services/form-rules.service';
import { AwardResearchSection } from './award-kinds.config';

export interface ResearchRequirement {
  field: string;
  label: string;
  /** الحقل مطلوب فقط عندما يكون دور الباحث «مراسل» أو «مشارك». */
  conditionalOnRole?: boolean;
  /** الحقل مطلوب فقط عندما تكون البطاقة مفهرسة في Scopus (isScopusIndexed === true). */
  conditionalOnScopus?: boolean;
  /** الحقل مطلوب فقط عندما يكون تصنيف البطاقة (classification) مساويًا لهذه القيمة. */
  conditionalOnClassification?: string;
  /** حقل رقمي — القيمة 0 مقبولة. */
  numeric?: boolean;
}

const COMMON_REQUIREMENTS: readonly ResearchRequirement[] = [
  { field: 'researchTitle', label: 'عنوان البحث' },
  { field: 'researchUrl', label: 'رابط البحث' },
  { field: 'journalTitle', label: 'عنوان المجلة' },
  { field: 'journalUrl', label: 'رابط المجلة' },
  { field: 'journal_ISSN', label: 'ISSN' },
  { field: 'impactFactor', label: 'معامل التأثير', numeric: true },
  { field: 'pageCountFrom', label: 'الصفحة الابتدائية' },
  { field: 'pageCountTo', label: 'الصفحة النهائية' },
  { field: 'DOIFactor', label: 'DOI' },
  { field: 'publishDate', label: 'تاريخ النشر' },
];

/** الحقول المطلوبة في كل بطاقة بحث — مصدر واحد لكل الجوائز. */
export const researchRequirements = (
  section: AwardResearchSection,
  options: { includeAuthors?: boolean } = {},
): readonly ResearchRequirement[] => {
  const list: ResearchRequirement[] = [...COMMON_REQUIREMENTS];

  if (section.hasResearcherRole) {
    list.push({ field: 'researcherRole', label: 'دور الباحث' });
    if (options.includeAuthors !== false) {
      list.push({
        field: 'researchAuthors',
        label: 'المؤلفون',
        conditionalOnRole: true,
      });
    }
  }

  if (section.arrayName === 'scientificInternationalResearch') {
    list.push({ field: 'classification', label: 'تصنيف البحث' });
    list.push({
      field: 'quartile',
      label: 'الربع (Quartile)',
      conditionalOnScopus: true,
      conditionalOnClassification: 'scopusWos',
    });
    list.push({
      field: 'councilRatingBand',
      label: 'فئة المجلس الأعلى',
      conditionalOnClassification: 'council',
    });
    return list;
  }

  if (section.hasQuartile) {
    // مطابق للباك (superRefine): الربع مطلوب فقط للمجلات المفهرسة في Scopus.
    list.push({ field: 'quartile', label: 'الربع (Quartile)', conditionalOnScopus: true });
  } else if (section.arrayName === 'councilApprovedResearch') {
    list.push({ field: 'councilRatingBand', label: 'تقدير المجلس' });
  }

  return list;
};

const isBlank = (value: unknown): boolean =>
  value === null ||
  value === undefined ||
  (typeof value === 'string' && value.trim() === '') ||
  (Array.isArray(value) && value.length === 0);

const hasValue = (value: unknown, numeric = false): boolean => {
  if (numeric) return value !== null && value !== undefined && value !== '';
  return !isBlank(value);
};

export interface ResearchValidationOptions {
  /** الدالة تُرجع true إذا كان للبطاقة ملف إثبات (جديد أو محفوظ). */
  hasProof?: (index: number) => boolean;
  /** هل يلزم ملف إثبات لكل بطاقة بحث (حسب إعداد الجائزة)؟ */
  requiresProof?: boolean;
  /** اسم القسم كما يظهر للمستخدم — افتراضيًا عنوان القسم في الإعدادات. */
  sectionLabel?: string;
  /** استثناء حقل المؤلفين من التحقق (جوائز القطاع الإنساني). */
  includeAuthors?: boolean;
}

/**
 * أخطاء بطاقات البحث المطلوبة — رسالة واحدة لكل حقل مع اسم القسم ورقم البطاقة.
 * تُستخدم في «التالي» وفي التقديم النهائي لكل الجوائز.
 */
export const researchEntriesErrors = (
  entries: FormArray,
  section: AwardResearchSection,
  options: ResearchValidationOptions = {},
): FormFieldError[] => {
  const errors: FormFieldError[] = [];
  if (!section.enabled) return errors;

  const sectionLabel = options.sectionLabel || section.title;
  const requirements = researchRequirements(section, {
    includeAuthors: options.includeAuthors,
  });

  entries.controls.forEach((control, index) => {
    const group = control as FormGroup;
    const cardLabel = `${sectionLabel} — البحث رقم ${index + 1}`;

    const push = (field: string, message: string, hint = ''): void => {
      errors.push({
        key: `${section.arrayName}.${index}.${field}`,
        path: `${section.arrayName}.${index}.${field}`,
        label: cardLabel,
        message,
        hint,
      });
    };

    for (const requirement of requirements) {
      const controlValue = group.get(requirement.field)?.value;

      if (requirement.conditionalOnRole) {
        const role = String(group.get('researcherRole')?.value || '').trim();
        if (role !== 'مراسل' && role !== 'مشارك') continue;
      }

      if (requirement.conditionalOnScopus && group.get('isScopusIndexed')?.value !== true) {
        continue;
      }

      if (
        requirement.conditionalOnClassification &&
        group.get('classification')?.value !== requirement.conditionalOnClassification
      ) {
        continue;
      }

      if (!hasValue(controlValue, requirement.numeric)) {
        push(
          requirement.field,
          `${requirement.label} مطلوب`,
          `${cardLabel}: أدخل ${requirement.label}.`,
        );
      }
    }

    const from = String(group.get('pageCountFrom')?.value ?? '').trim();
    const to = String(group.get('pageCountTo')?.value ?? '').trim();
    if (from && to && Number(from) > Number(to)) {
      push(
        'pageCountTo',
        'رقم الصفحة الابتدائية يجب أن يكون أصغر من أو يساوي رقم الصفحة النهائية',
      );
    }

    if (options.requiresProof && !options.hasProof?.(index)) {
      push('file', 'ملف إثبات البحث مطلوب', `${cardLabel}: أرفق ملف إثبات البحث.`);
    }

  });

  return errors;
};
