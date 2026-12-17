/**
 * إرشادات الدرجات للمتقدم — ماذا يرفع كل حقل/زر وكم عليه من الدرجات.
 *
 * الحدود القصوى (points) تُشتق من AWARD_SCORING (المطابقة لحدود الباك
 * في ملفات scoring.js) حتى لا تنحرف عن التصحيح الفعلي، ونصوص
 * «كيف تُحتسب» من scoreInfo/hints في ملفات التصحيح بالباك
 * ومن عناوين بنود الاستمارات الحالية.
 */
import { AwardKindKey } from './award-kinds.config';
import {
  awardHintForCategory,
  awardHintItem,
  awardHintMax,
  awardHintSection,
  awardHintText,
  awardHintsOf,
} from './award-hints.config';
import { AWARD_SCORING, awardItemMaxOf } from './award-scoring.config';

export interface ScoreHint {
  /** شارة الدرجات الظاهرة في سطر الطي، مثال: «حتى 6 درجات». */
  points: string;
  /** كيف تُحتسب الدرجة (لكل عنصر + الحد الأقصى). */
  detail: string;
  /** ماذا يرفع المتقدم في زر/حقل الإثبات. */
  upload: string;
}

export interface AwardFieldHints {
  personal: ScoreHint;
  councilResearch?: ScoreHint;
  internationalResearch?: ScoreHint;
  publishingHIndex?: ScoreHint;
  publishingCitations?: ScoreHint;
  publishingProof?: ScoreHint;
  publishedWorks: ScoreHint;
  translationWorks?: ScoreHint;
  communityActivities: ScoreHint;
  administrativePositions: ScoreHint;
  /** تلميح كل كاتيجوري نشاط بمفتاحه في الاستمارة (group.key). */
  byCategory: Readonly<Record<string, ScoreHint>>;
}

/** الحد الأقصى لبند تصحيح مجدول — يُشتق من المصدر المركزي في award-scoring.config مباشرة. */
export const scoreMaxOf = (kind: AwardKindKey, scoringKey: string): number | undefined =>
  awardHintMax(kind, scoringKey) ?? awardItemMaxOf(kind, scoringKey);

/** ماذا يرفع المتقدم — نصوص عامة حسب نوع البند (لا تتغير بالجائزة). */
const UPLOAD_TEXT: Readonly<Record<string, string>> = {
  awardsGrantsPatents:
    'ارفع مستنداً يثبت الجائزة أو المنحة أو براءة الاختراع (شهادة أو خطاب رسمي من الجهة المانحة/المُصدِرة يوضح الاسم والجهة والتاريخ)، بعد تفعيل البند وتحديد عدده.',
  scientificBodyMembership:
    'ارفع ما يثبت العضوية أو عضوية هيئة التحرير (خطاب أو بطاقة عضوية أو لقطة من موقع الهيئة/المجلة يظهر فيها اسمك).',
  conferenceParticipation:
    'ارفع ما يثبت المشاركة (شهادة حضور أو مشاركة، أو خطاب قبول البحث، أو برنامج المؤتمر موضحاً فيه اسمك ونوع المشاركة: إلقاء/تنظيم/رئاسة جلسة).',
  thesisSupervision:
    'ارفع ما يثبت الإشراف (خطاب/قرار الإشراف أو صفحة بيانات الرسالة موضحاً بها اسم المشرف ودرجة الرسالة).',
  reviewActivities:
    'ارفع ما يثبت التحكيم (خطاب من المجلة أو الجهة يوضح اسمك والمجلة/الرسالة/الكتاب وتاريخ التحكيم).',
  publishedWorks:
    'ارفع غلاف المؤلف وصفحة البيانات (دار النشر وISBN..) أو رابط الناشر، واختر «النوع» بدقة لأنه هو ما يحدد درجة المؤلف.',
  fundedResearch:
    'ارفع خطاب/عقد التمويل أو إقرار الجهة الممولة موضحاً دورك (باحث رئيسي/مشارك) والجهة الممولة، أو قرار إنشاء المركز/المعمل البحثي.',
  academicActivities:
    'ارفع مستند إثبات لكل عنصر تفعّله ضمن هذا البند المجمّع (للإشراف: خطاب الإشراف؛ للمؤلفات: الغلاف وبيانات النشر؛ للتحكيم: خطاب المجلة).',
  combinedGroupScore:
    'ارفع مستند إثبات لكل عنصر تفعّله: للمؤلفات (الغلاف وبيانات النشر)، وللتحكيم (خطاب الجهة)، وللمشروعات (خطاب التمويل)، وللتحقيق والترجمة (مستند إثبات الترجمة). العناصر بلا إثبات لا تُحتسب.',
  communityActivities:
    'ارفع ما يثبت النشاط (خطاب أو شهادة أو قرار مشاركة يوضح نوع النشاط وتاريخه)، واختر نوع النشاط من القائمة ثم حدّد العدد عند وجوده.',
  communityActivitySub:
    'ارفع ما يثبت النشاط (خطاب أو شهادة أو قرار مشاركة يوضح نوع النشاط وتاريخه)، واختر نوع النشاط من القائمة ثم حدّد العدد عند وجوده.',
  administrativePositions:
    'ارفع قرار التعيين أو خطاباً رسمياً يوضح المنصب والجهة وفترة تولّيه.',
  block6:
    'ارفع مستنداً رسمياً لكل نشاط أو منصب (قرار/خطاب يوضح النوع والجهة والتاريخ)؛ يُحتسب كل نوع بوزنه الموضح ثم يُطبَّق الحد الأقصى للبند.',
  hindexScore:
    'ارفع لقطة حديثة من ملفك على Google Scholar أو Scopus يظهر فيها مؤشر H-index واسمك بوضوح.',
  citationsScore:
    'ارفع لقطة/تصديراً حديثاً من ملفك على Google Scholar أو Scopus يظهر فيه إجمالي الاستشهادات واسمك بوضوح.',
  publishingProof:
    'ارفع مستنداً واحداً حديثاً يثبت H-index ومجموع الاستشهادات معاً (لقطة من Google Scholar أو Scopus يظهر فيها الرقمان واسمك).',
  research:
    'املأ بيانات النشر كاملة من صفحة المجلة (عنوان البحث ورابطه، المجلة وISSN ورابطها، تاريخ النشر، DOI ومعامل التأثير والصفحات)؛ دقة الربع/نطاق المجلس والدور والتخصص هي ما يحدد درجة البحث.',
  default:
    'ارفع مستند إثبات واضحاً (PDF أو صورة) يطابق البند المفعّل، على أن يظهر فيه الاسم والجهة والتاريخ.',
};

const PERSONAL_HINT: ScoreHint = {
  points: 'بدون درجات',
  detail:
    'البيانات الشخصية لا تدخل في مجموع درجات الجائزة (100 درجة)؛ تُستخدم للتحقق من الهوية والأهلية والتواصل. تأكد من صحتها كما هي في ملفك الشخصي.',
  upload: 'لا يوجد رفع ملفات في هذه الخطوة.',
};

/** تحويل مفتاح كاتيجوري الاستمارة إلى مفتاح بند التصحيح في AWARD_SCORING. */
const CATEGORY_ALIASES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  superiority: {
    administrativePositions: 'communityActivities',
    bookTranslations: 'publishedWorks',
  },
  encouraging: {
    thesisSupervision: 'academicActivities',
    reviewActivities: 'academicActivities',
    publishedWorks: 'academicActivities',
    bookTranslations: 'academicActivities',
    administrativePositions: 'communityActivities',
  },
  appreciation: {
    communityActivities: 'communityActivitySub',
    bookTranslations: 'publishedWorks',
  },
  superiorityHuman: {
    reviewActivities: 'combinedGroupScore',
    fundedResearch: 'combinedGroupScore',
    publishedWorks: 'combinedGroupScore',
    bookTranslations: 'combinedGroupScore',
    communityActivities: 'block6',
    administrativePositions: 'block6',
  },
  encouragingHuman: {
    thesisSupervision: 'publishedWorks_reviewActivities_thesisSupervision',
    reviewActivities: 'publishedWorks_reviewActivities_thesisSupervision',
    publishedWorks: 'publishedWorks_reviewActivities_thesisSupervision',
    bookTranslations: 'publishedWorks_reviewActivities_thesisSupervision',
    administrativePositions: 'communityActivities',
  },
  appreciationHuman: {
    communityActivities: 'communityActivitiesSub',
    reviewActivities: 'publishedWorks_reviewActivities_fundedResearch_bookTranslation',
    fundedResearch: 'publishedWorks_reviewActivities_fundedResearch_bookTranslation',
    publishedWorks: 'publishedWorks_reviewActivities_fundedResearch_bookTranslation',
    bookTranslations: 'publishedWorks_reviewActivities_fundedResearch_bookTranslation',
  },
  scientificPublishing: {},
};

/** نص التلميح الرسمي من المصدر الواحد (لا نصوص محلية). */
const detailOf = (kind: AwardKindKey, scoringKey: string): string =>
  awardHintText(kind, scoringKey);

const uploadOf = (scoringKey: string): string =>
  UPLOAD_TEXT[scoringKey] ?? UPLOAD_TEXT['default'];

const hintForScoringKey = (kind: AwardKindKey, scoringKey: string): ScoreHint => {
  const max = scoreMaxOf(kind, scoringKey);
  return {
    points: max !== undefined ? `حتى ${max} ${max === 1 ? 'درجة' : 'درجات'}` : '',
    detail: detailOf(kind, scoringKey),
    upload: uploadOf(scoringKey),
  };
};

/** تلميح كاتيجوري نشاط بمفتاحه في الاستمارة (group.key). */
export const categoryScoreHint = (kind: AwardKindKey, categoryKey: string): ScoreHint => {
  const scoringKey = CATEGORY_ALIASES[kind]?.[categoryKey] ?? categoryKey;
  const hint = hintForScoringKey(kind, scoringKey);
  if (hint.detail) return hint;
  const sectionHint = awardHintForCategory(kind, categoryKey);
  return {
    points: hint.points || pointsBadge(sectionHint?.max),
    detail: sectionHint?.hint ?? '',
    upload: uploadOf(scoringKey),
  };
};

/** جدول المجلس الأعلى كنص (من COUNCIL_SCORE_TABLE). */
const pointsBadge = (max: number | undefined): string =>
  max === undefined ? '' : `حتى ${max} ${max === 1 ? 'درجة' : 'درجات'}`;

/**
 * إرشاد قسم النشر: النص الرسمي للبند (أو بنود القسم) من المصدر الواحد،
 * والشارة من حد البند/القسم نفسه.
 */
const researchHints = (
  kind: AwardKindKey,
): Pick<AwardFieldHints, 'councilResearch' | 'internationalResearch'> => {
  const councilItem = awardHintItem(kind, 'councilApprovedResearchScore');
  const council: ScoreHint | undefined = councilItem
    ? {
        points: pointsBadge(councilItem.max),
        detail: councilItem.hint,
        upload: UPLOAD_TEXT['research'],
      }
    : undefined;

  const internationalSection = awardHintSection(kind, 'internationalResearchEvaluationScore');
  const internationalItem = awardHintItem(kind, 'internationalResearchScore');
  const international: ScoreHint | undefined = internationalSection
    ? {
        points: pointsBadge(internationalSection.max),
        detail: internationalSection.items.map((item) => item.hint).join(' '),
        upload: UPLOAD_TEXT['research'],
      }
    : internationalItem
      ? {
          points: pointsBadge(internationalItem.max),
          detail: internationalItem.hint,
          upload: UPLOAD_TEXT['research'],
        }
      : undefined;

  return { councilResearch: council, internationalResearch: international };
};

/** إرشادات الجائزة كاملة لاستخدامها في الاستمارة. */
export const awardFieldHints = (kind: AwardKindKey): AwardFieldHints => {
  const scoring = AWARD_SCORING[kind];
  const categoryKeys = new Set<string>(
    (awardHintsOf(kind)?.sections ?? []).flatMap((section) => [
      section.key,
      ...section.items.map((item) => item.key),
    ]),
  );
  Object.keys(CATEGORY_ALIASES[kind] ?? {}).forEach((key) => categoryKeys.add(key));
  const byCategory: Record<string, ScoreHint> = {};
  categoryKeys.forEach((key) => {
    byCategory[key] = categoryScoreHint(kind, key);
  });

  const hasPublishing = scoring?.sections.some((section) => section.key === 'internationalPublication');
  const publishedScoringKey =
    kind === 'superiorityHuman'
      ? 'combinedGroupScore'
      : kind === 'appreciationHuman'
        ? 'publishedWorks_reviewActivities_fundedResearch_bookTranslation'
        : kind === 'encouragingHuman'
          ? 'publishedWorks_reviewActivities_thesisSupervision'
          : kind === 'encouraging'
            ? 'academicActivities'
            : 'publishedWorks';

  return {
    personal: PERSONAL_HINT,
    ...researchHints(kind),
    publishingHIndex: hasPublishing ? hintForScoringKey(kind, 'hindexScore') : undefined,
    publishingCitations: hasPublishing ? hintForScoringKey(kind, 'citationsScore') : undefined,
    publishingProof: hasPublishing
      ? {
          points: scoring?.sections.find((section) => section.key === 'internationalPublication')?.max
            ? `حتى ${scoring.sections.find((section) => section.key === 'internationalPublication')!.max} درجة لقسم النشر الدولي`
            : '',
          detail: `${detailOf(kind, 'hindexScore')} ${detailOf(kind, 'citationsScore')}`.trim(),
          upload: UPLOAD_TEXT['publishingProof'],
        }
      : undefined,
    publishedWorks: hintForScoringKey(kind, publishedScoringKey),
    translationWorks:
      kind.endsWith('Human') ? hintForScoringKey(kind, publishedScoringKey) : undefined,
    communityActivities: categoryScoreHint(kind, 'communityActivities'),
    administrativePositions: categoryScoreHint(kind, 'administrativePositions'),
    byCategory,
  };
};

/**
 * التلميح المناسب لزر رفع الإثبات حسب مفتاحه في الاستمارة
 * (مثل scientificActivity.fundedResearch.isMain أو publishedWorks.0).
 */
export const proofScoreHint = (kind: AwardKindKey, proofKey: string): ScoreHint => {
  const segments = proofKey.split('.');
  const has = (segment: string): boolean => segments.includes(segment);

  if (has('internationalPublishing')) {
    return awardFieldHints(kind).publishingProof ?? hintForScoringKey(kind, 'hindexScore');
  }
  if (has('bookTranslations') || has('translationWorks')) {
    return categoryScoreHint(kind, 'bookTranslations');
  }
  if (has('publishedWorks')) {
    return awardFieldHints(kind).publishedWorks;
  }
  if (has('administrativePositions')) {
    return categoryScoreHint(kind, 'administrativePositions');
  }
  if (has('communityActivities')) {
    return categoryScoreHint(kind, 'communityActivities');
  }
  if (has('fundedResearch')) return categoryScoreHint(kind, 'fundedResearch');
  if (has('thesisSupervision')) return categoryScoreHint(kind, 'thesisSupervision');
  if (has('reviewActivities')) return categoryScoreHint(kind, 'reviewActivities');
  if (has('conferenceParticipation')) return categoryScoreHint(kind, 'conferenceParticipation');
  if (has('scientificBodyMembership')) return categoryScoreHint(kind, 'scientificBodyMembership');
  if (has('academicActivities')) return categoryScoreHint(kind, 'academicActivities');
  if (has('awardsGrantsPatents')) return categoryScoreHint(kind, 'awardsGrantsPatents');

  return {
    points: '',
    detail: '',
    upload: UPLOAD_TEXT['default'],
  };
};
