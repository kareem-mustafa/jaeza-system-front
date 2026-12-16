import { awardItemMaxOf, awardSectionMaxOf, AWARD_SCORING } from '../../core/award-form/award-scoring.config';
/**
 * احتساب درجات استمارة «جائزة الجامعة التقديرية في العلوم الإنسانية
 * والتربوية والتجارية» في الواجهة.
 *
 * هذه الدوال مرآة لقواعد الباك (`utils/appreciation/human/scoring.js`)
 * ولا تُستخدم في أي جائزة أخرى. الباك يبقى المصدر النهائي للدرجة؛
 * الغرض هنا عرض الدرجة المحتسبة للمحكّم قبل الحفظ وتهيئة الحقول بها.
 *
 * الأقسام: أ) النشر العلمي الدولي 35 (بحد أقصى 7 أبحاث من آخر 5 سنوات)
 * ب) الأنشطة العلمية والمجتمعية 40، ج) الأنشطة الإدارية والمجتمعية 25،
 * والمجموع 100.
 */

export const HUMAN_SCORE_LIMITS = {
  publication: awardSectionMaxOf('appreciationHuman', 'scientificPublishing') ?? 35,
  scientificActivity: awardSectionMaxOf('appreciationHuman', 'scientificActivity') ?? 40,
  communityActivity: awardSectionMaxOf('appreciationHuman', 'communityActivity') ?? 25,
  final: AWARD_SCORING['appreciationHuman'].total,
  awardsGrantsPatents: awardItemMaxOf('appreciationHuman', 'awardsGrantsPatents') ?? 5,
  scientificBodyMembership: awardItemMaxOf('appreciationHuman', 'scientificBodyMembership') ?? 5,
  conferenceParticipation: awardItemMaxOf('appreciationHuman', 'conferenceParticipation') ?? 5,
  thesisSupervision: awardItemMaxOf('appreciationHuman', 'thesisSupervision') ?? 15,
  combinedActivity:
    'publishedWorks_reviewActivities_fundedResearch_bookTranslation',
  combinedActivityMax: awardItemMaxOf('appreciationHuman', 'combinedGroupScore') ?? 10,
  communityActivitiesSub: awardItemMaxOf('appreciationHuman', 'communityActivities') ?? 20,
  administrativePositions: awardItemMaxOf('appreciationHuman', 'administrativePositions') ?? 5,
  researchScoreMax: 5,
  researcherRoleScoreMax: 2,
  maxResearchPapers: 7,
  researchYearsWindow: 5,
} as const;

/** درجة دور الباحث (تُستقطع من درجة الجدول في `researchScore` وتُرسَل منفصلة). */
export const HUMAN_RESEARCHER_ROLE_POINTS: Readonly<Record<string, number>> = {
  'وحيد': 2,
  'مراسل': 1,
  'مشارك': 0.5,
};

/** جدول أبحاث المجلس الأعلى: نطاق التقييم ← (متخصصة/غير متخصصة). */
export const HUMAN_COUNCIL_SCORE_TABLE: Readonly<
  Record<string, Readonly<Record<string, number>>>
> = {
  '7': { true: 5, false: 4 },
  '5-6': { true: 4, false: 3 },
  '3-4': { true: 3, false: 2 },
  '1-2': { true: 2, false: 1 },
};

/** جدول الأبحاث الدولية: الربع ← دور الباحث ← (متخصصة/غير متخصصة) — الدرجة الكلية للبحث. */
export const HUMAN_INTERNATIONAL_SCORE_TABLE: Readonly<
  Record<string, Readonly<Record<string, Readonly<Record<string, number>>>>>
> = {
  q1: {
    'وحيد': { true: 7, false: 6 },
    'مراسل': { true: 6, false: 5 },
    'مشارك': { true: 5, false: 4 },
  },
  q2: {
    'وحيد': { true: 6, false: 5 },
    'مراسل': { true: 5, false: 4 },
    'مشارك': { true: 4, false: 3 },
  },
  q3: {
    'وحيد': { true: 5, false: 4 },
    'مراسل': { true: 4, false: 3 },
    'مشارك': { true: 3, false: 2 },
  },
  q4: {
    'وحيد': { true: 4, false: 3 },
    'مراسل': { true: 3, false: 2 },
    'مشارك': { true: 2, false: 1 },
  },
};

type UnknownRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is UnknownRecord =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const isProvided = (value: unknown): boolean =>
  value !== null &&
  value !== undefined &&
  String(value).trim() !== '' &&
  Number.isFinite(Number(value));

const clamp = (value: number, max: number): number =>
  Math.min(Math.max(value, 0), max);

const round2 = (value: number): number => Math.round(value * 100) / 100;

const normalizeTitleKey = (value: unknown): string =>
  String(value ?? '')
    .trim()
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[ًٌٍَُِّْـ]/g, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');

/** عدد وحدات عنصر `{ active, count }` — أو وحدة واحدة عند التفعيل بلا عدد. */
export const humanFlagCount = (flag: unknown): number => {
  if (flag === null || flag === undefined) return 0;
  if (typeof flag === 'number') {
    return isProvided(flag) ? Math.max(0, Math.floor(flag)) : 0;
  }
  if (!isRecord(flag)) return 0;
  if (flag['active'] === false) return 0;
  if (isProvided(flag['count'])) {
    const count = Number(flag['count']);
    return count > 0 ? Math.floor(count) : 0;
  }
  return flag['active'] === true ? 1 : 0;
};

const sumScope = (
  scope: unknown,
  entries: ReadonlyArray<readonly [string, number]>,
): number => {
  if (!isRecord(scope) || scope['active'] === false) return 0;
  let total = 0;
  for (const [key, points] of entries) {
    total += humanFlagCount(scope[key]) * points;
  }
  return total;
};

/** تطبيع دور الباحث بالقيم الرسمية. */
export const humanNormalizeResearcherRole = (value: unknown): string => {
  const text = String(value ?? '').trim().replace(/\s+/g, ' ');
  if (!text) return '';
  const key = normalizeTitleKey(text).toLowerCase();
  const aliases: Record<string, string> = {
    'وحيد': 'وحيد',
    'single': 'وحيد',
    'single author': 'وحيد',
    'باحث اول': 'وحيد',
    'first': 'وحيد',
    'first author': 'وحيد',
    'مراسل': 'مراسل',
    'باحث مراسل': 'مراسل',
    'corresponding': 'مراسل',
    'corresponding author': 'مراسل',
    'مشارك': 'مشارك',
    'باحث مشارك': 'مشارك',
    'غير ذلك': 'مشارك',
    'participant': 'مشارك',
    'co-author': 'مشارك',
    'coauthor': 'مشارك',
  };
  return aliases[key] ?? text;
};

/** تطبيع الربع (q1..q4) من أي صيغة واردة في بيانات الطلب. */
export const humanNormalizeQuartile = (value: unknown): string => {
  const text = String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  const aliases: Record<string, string> = {
    'q1': 'q1', 'q 1': 'q1', '1': 'q1',
    'q2': 'q2', 'q 2': 'q2', '2': 'q2',
    'q3': 'q3', 'q 3': 'q3', '3': 'q3',
    'q4': 'q4', 'q 4': 'q4', '4': 'q4',
  };
  return aliases[text] ?? text;
};

/** تطبيع «متخصصة» إلى boolean — أو null عند الغياب/عدم الوضوح. */
export const humanNormalizeIsSpecialized = (value: unknown): boolean | null => {
  if (typeof value === 'boolean') return value;
  if (value === null || value === undefined) return null;
  const text = normalizeTitleKey(value).toLowerCase();
  if (!text) return null;
  if (['true', '1', 'نعم', 'yes'].includes(text)) return true;
  if (['false', '0', 'لا', 'no'].includes(text)) return false;
  return null;
};

export interface HumanResearchParts {
  /** الدرجة الكلية للبحث من الجدول الرسمي. */
  total: number;
  /** حقل `researchScore` المُرسَل للباك (الكلية − درجة الدور للأبحاث الدولية). */
  researchScore: number;
  /** حقل `researcherRoleScore` (للأبحاث الدولية فقط). */
  researcherRoleScore: number;
}

/** درجة بحث المجلس من نطاق التقييم والتخصص — أو null عند نقص البيانات. */
export const humanCouncilResearchParts = (entry: unknown): HumanResearchParts | null => {
  if (!isRecord(entry)) return null;
  const band = String(entry['councilRatingBand'] ?? '').trim();
  const specialized = humanNormalizeIsSpecialized(entry['isSpecialized']);
  const row = HUMAN_COUNCIL_SCORE_TABLE[band];
  if (!row || specialized === null) return null;
  const total = row[String(specialized)];
  return { total, researchScore: total, researcherRoleScore: 0 };
};

/** درجة البحث الدولي من الربع والدور والتخصص — أو null عند نقص البيانات. */
export const humanInternationalResearchParts = (
  entry: unknown,
): HumanResearchParts | null => {
  if (!isRecord(entry)) return null;
  const quartile = humanNormalizeQuartile(entry['quartile']);
  const role = humanNormalizeResearcherRole(
    entry['researcherRole'],
  );
  const specialized = humanNormalizeIsSpecialized(entry['isSpecialized']);
  const row = HUMAN_INTERNATIONAL_SCORE_TABLE[quartile]?.[role];
  if (!row || specialized === null) return null;
  const total = row[String(specialized)];
  const roleScore = HUMAN_RESEARCHER_ROLE_POINTS[role] ?? 0;
  return {
    total,
    researchScore: round2(total - roleScore),
    researcherRoleScore: round2(roleScore),
  };
};

/** الدرجة المحتسبة لبحث واحد من بيانات الطلب (مجلس أو دولي). */
export const humanResearchDerivedParts = (
  entry: unknown,
  fromCouncil: boolean,
): HumanResearchParts | null =>
  fromCouncil
    ? humanCouncilResearchParts(entry)
    : humanInternationalResearchParts(entry);

/**
 * فهارس الأبحاث المحتسبة فعليًا في القسم (أ): أفضل 7 أبحاث إجمالًا
 * (مجلس + دولي) ضمن آخر 5 سنوات — مرآة لاختيار الباك عند الحفظ.
 * الأبحاث الأقدم من النافذة لا تُحتسب، وعند تساوي الدرجات يُقدَّم الأسبق.
 */
export const humanCountedResearchIndexes = (
  rows: ReadonlyArray<{ total: number; publishDate?: unknown }>,
  application: unknown,
): Set<number> => {
  const referenceRaw = isRecord(application)
    ? application['submittedAt'] ??
      application['submittedDate'] ??
      application['applicationDate'] ??
      application['createdAt'] ??
      application['updatedAt']
    : undefined;
  const reference = referenceRaw ? new Date(String(referenceRaw)) : null;
  const hasReference = reference !== null && !Number.isNaN(reference.getTime());

  const withinWindow = (publishDate: unknown): boolean => {
    if (!hasReference || publishDate === null || publishDate === undefined || publishDate === '') {
      return true;
    }
    const date = new Date(String(publishDate));
    if (Number.isNaN(date.getTime())) return true;
    const cutoff = new Date(
      Date.UTC(
        reference!.getUTCFullYear() - HUMAN_SCORE_LIMITS.researchYearsWindow,
        reference!.getUTCMonth(),
        reference!.getUTCDate(),
      ),
    );
    return date.getTime() >= cutoff.getTime();
  };

  const eligible = rows
    .map((row, index) => ({ index, total: row.total }))
    .filter((row) => withinWindow(rows[row.index]?.publishDate));
  eligible.sort((a, b) => b.total - a.total || a.index - b.index);
  return new Set(
    eligible.slice(0, HUMAN_SCORE_LIMITS.maxResearchPapers).map((row) => row.index),
  );
};

/** الجوائز والمنح وبراءات الاختراع: عالمي=2، إقليمي=1، محلي=0.5 — بحد أقصى 5. */
export const humanAwardsScore = (value: unknown): number => {
  if (!isRecord(value)) return 0;
  const total =
    sumScope(value['isGlobal'], [
      ['award', 2],
      ['grants', 2],
      ['patents', 2],
    ]) +
    sumScope(value['isRegional'], [
      ['award', 1],
      ['grants', 1],
    ]) +
    sumScope(value['isLocal'], [['award', 0.5]]);
  return clamp(round2(total), HUMAN_SCORE_LIMITS.awardsGrantsPatents);
};

/** هيئات النشر والجمعيات: تحرير دولي Scopus/WOS=1، جمعية متخصصة=0.5 — بحد أقصى 5. */
export const humanMembershipScore = (value: unknown): number => {
  if (!isRecord(value)) return 0;
  const total =
    humanFlagCount(value['isInternational']) * 1 +
    humanFlagCount(value['isSpecial']) * 0.5 +
    humanFlagCount(value['isLocal']) * 0.5;
  return clamp(round2(total), HUMAN_SCORE_LIMITS.scientificBodyMembership);
};

/**
 * المؤتمرات وورش العمل والمعارض الفنية — بحد أقصى 5:
 * حضور دولي بإلقاء بحث=1، حضور محلي بإلقاء بحث=0.5،
 * تنظيم/رئاسة جلسات=0.5، معرض فني=0.5.
 */
export const humanConferenceScore = (value: unknown): number => {
  if (!isRecord(value)) return 0;
  const total =
    humanFlagCount(value['isInternationalConference']) * 1 +
    humanFlagCount(value['isLocalConference']) * 0.5 +
    humanFlagCount(value['isParticipatingConference'] ?? value['isOrganizing']) * 0.5 +
    humanFlagCount(value['isInternationalArtsExhibition']) * 0.5 +
    humanFlagCount(value['isLocalArtsExhibition']) * 0.5;
  return clamp(round2(total), HUMAN_SCORE_LIMITS.conferenceParticipation);
};

/** الإشراف على الرسائل العلمية: درجة واحدة لكل رسالة — بحد أقصى 15. */
export const humanThesisSupervisionScore = (value: unknown): number => {
  const wrapped = isRecord(value) ? value['isSupervised'] ?? value : value;
  const count = humanFlagCount(wrapped);
  return clamp(count, HUMAN_SCORE_LIMITS.thesisSupervision);
};

const PUBLICATION_SCOPE_ALIASES: Readonly<Record<string, string>> = {
  'international': 'international',
  'دولي': 'international',
  'دولية': 'international',
  'local': 'local',
  'محلي': 'local',
  'محلية': 'local',
  'chapter': 'chapter',
  'فصل': 'chapter',
  'فصل من كتاب': 'chapter',
  'review': 'review',
  'مراجعة': 'review',
};

const PUBLICATION_SCOPE_POINTS: Readonly<Record<string, number>> = {
  international: 2,
  local: 1,
  chapter: 1,
  review: 0.5,
};

/** المؤلفات: كتاب دولي=2، محلي=1، فصل في كتاب=1، بحث مرجعي=0.5 (قبل سقف البند المجمع). */
export const humanPublishedWorksScore = (value: unknown): number => {
  if (!Array.isArray(value)) return 0;
  const total = value.reduce((sum, row) => {
    const raw = isRecord(row) ? normalizeTitleKey(row['scope']).toLowerCase() : '';
    const scope = PUBLICATION_SCOPE_ALIASES[raw] || raw;
    return sum + (PUBLICATION_SCOPE_POINTS[scope] ?? 0);
  }, 0);
  return round2(total);
};

/** التحكيم: دولي Scopus/WOS=1، محلي متخصصة=0.5، رسالة/كتاب=0.5، لجان ترقيات=1. */
export const humanReviewActivitiesScore = (value: unknown): number => {
  if (!isRecord(value)) return 0;
  const total =
    humanFlagCount(value['isInternational']) * 1 +
    humanFlagCount(value['isLocal']) * 0.5 +
    humanFlagCount(value['isThesis']) * 0.5 +
    humanFlagCount(value['isBook']) * 0.5 +
    humanFlagCount(value['isPromotionCommittee']) * 1;
  return round2(total);
};

/** المشروعات الممولة: باحث رئيسي=2، مشارك=1، مشروع جامعي=0.5. */
export const humanFundedResearchScore = (value: unknown): number => {
  if (!isRecord(value)) return 0;
  const total =
    humanFlagCount(value['isMain']) * 2 +
    humanFlagCount(value['isParticipant']) * 1 +
    humanFlagCount(value['isUni']) * 0.5 +
    humanFlagCount(value['isCenterOrLab']) * 0;
  return round2(total);
};

/** تحقيق وترجمة الكتب: 3 درجات لكل كتاب. */
export const humanBookTranslationsScore = (
  list: unknown,
  singleValue?: unknown,
): number => {
  const count = Array.isArray(list) ? list.length : humanFlagCount(singleValue);
  return round2(count * 3);
};

/** البند المجمع (ب5): مؤلفات + تحكيم + مشروعات + تحقيق وترجمة — بحد أقصى 10. */
export const humanCombinedActivityScore = (sources: {
  publishedWorks?: unknown;
  reviewActivities?: unknown;
  fundedResearch?: unknown;
  bookTranslations?: unknown;
  bookTranslation?: unknown;
}): number => {
  const total =
    humanPublishedWorksScore(sources.publishedWorks) +
    humanReviewActivitiesScore(sources.reviewActivities) +
    humanFundedResearchScore(sources.fundedResearch) +
    humanBookTranslationsScore(sources.bookTranslations, sources.bookTranslation);
  return clamp(round2(total), HUMAN_SCORE_LIMITS.combinedActivityMax);
};

const COMMUNITY_ACTIVITY_POINTS: Readonly<Record<string, number>> = {
  'المشاركة في إعداد وتنفيذ البرامج الدراسية': 2,
  'المشروعات القومية': 3,
  'المشاريع القومية': 3,
  'المشاركة في المشاريع القومية': 3,
  'المشاركة في المشروعات القومية': 3,
  'استشارات وخدمات مجتمعية وثقافية': 2,
  'استشارات وخدمات مجتمعية': 2,
  'برامج ذات مردود مجتمعي': 2,
  'الاشتراك في جمعيات خيرية ومنظمات المجتمع المدني': 2,
  'المشاركة في الأعمال الإنشائية': 2,
  'مدير وحدة الجودة بالكلية': 3,
  'رئيس معيار': 2,
  'عضو بأحد المعايير': 1,
  'أنشطة طلابية ومجتمعية': 2,
  'عضوية لجان ترقيات': 2,
  'القوافل': 2,
  'عضوية لجان علمية بالجامعة أو خارجها': 1,
  'المشاركة في أعمال الجودة': 2,
  'الأنشطة الجامعية': 2,
  'مشاركة في أعمال إنسانية': 2,
};

const ADMINISTRATIVE_POSITION_POINTS: Readonly<Record<string, number>> = {
  'رئيس جامعة': 5,
  'نائب رئيس جامعة': 5,
  'مناصب مرموقة خارج الجامعة': 5,
  'عميد كلية': 4,
  'وكيل كلية': 4,
  'رئيس قسم': 3,
  'مدير برنامج أكاديمي': 3,
};

const keyedPoints = (
  points: Readonly<Record<string, number>>,
): Map<string, number> =>
  new Map(
    Object.entries(points).map(([title, value]) => [
      normalizeTitleKey(title),
      value,
    ]),
  );

const COMMUNITY_POINTS_BY_KEY = keyedPoints(COMMUNITY_ACTIVITY_POINTS);
const ADMIN_POINTS_BY_KEY = keyedPoints(ADMINISTRATIVE_POSITION_POINTS);

const ADMINISTRATIVE_POSITION_PARENT = 'مناصب إدارية';

const titlesOf = (row: unknown): string[] => {
  if (!isRecord(row)) return [];
  const raw = row['title'] ?? row['administrativePosition'];
  const list = Array.isArray(raw) ? raw : [raw];
  return list
    .map((title) => String(title ?? '').trim())
    .filter((title) => Boolean(title));
};

/** الأنشطة المختلفة (ج1): درجة كل نشاط حسب نوعه — بحد أقصى 20. */
export const humanCommunityActivitiesScore = (value: unknown): number => {
  if (!Array.isArray(value)) return 0;
  const parentKey = normalizeTitleKey(ADMINISTRATIVE_POSITION_PARENT);
  const scored = new Set<string>();
  for (const row of value) {
    for (const title of titlesOf(row)) {
      const key = normalizeTitleKey(title);
      if (!key || key === parentKey) continue;
      if (COMMUNITY_POINTS_BY_KEY.has(key)) scored.add(key);
    }
  }
  let total = 0;
  for (const key of scored) total += COMMUNITY_POINTS_BY_KEY.get(key) || 0;
  return clamp(round2(total), HUMAN_SCORE_LIMITS.communityActivitiesSub);
};

/**
 * المناصب الإدارية (ج2): 5/4/3 حسب المنصب — بحد أقصى 5.
 * المصدر: صفوف `administrativePositions` المستقلة + المناصب المدمجة
 * داخل صفوف الأنشطة المجتمعية (نفس مصدر عرض التفاصيل في النظام).
 */
export const humanAdministrativePositionsScore = (
  positions: unknown,
  communityActivities?: unknown,
): number => {
  const titles = new Set<string>();
  const addTitles = (rows: unknown): void => {
    if (!Array.isArray(rows)) return;
    for (const row of rows) {
      for (const title of titlesOf(row)) {
        const key = normalizeTitleKey(title);
        if (key) titles.add(key);
      }
    }
  };
  addTitles(positions);
  if (Array.isArray(communityActivities)) {
    for (const row of communityActivities) {
      const position = isRecord(row)
        ? String(row['administrativePosition'] ?? '').trim()
        : '';
      const key = normalizeTitleKey(position);
      if (key) titles.add(key);
    }
  }
  let total = 0;
  for (const key of titles) total += ADMIN_POINTS_BY_KEY.get(key) || 0;
  return clamp(round2(total), HUMAN_SCORE_LIMITS.administrativePositions);
};

const activitySourceOf = (application: unknown, key: string): unknown => {
  if (!isRecord(application)) return undefined;
  const activity = application['scientificActivity'];
  if (!isRecord(activity)) return undefined;
  if (activity[key] !== undefined) return activity[key];
  const academic = activity['academicActivities'];
  if (isRecord(academic) && academic[key] !== undefined) return academic[key];
  return undefined;
};

export type HumanEvaluationGroupKey = 'scientificActivity' | 'communityActivities';

/**
 * الدرجة المحتسبة من بيانات الطلب لبند معيّن في القسمين (ب) و(ج).
 * ترجع `null` إذا لم تكن بيانات المصدر موجودة (حينها يُقبل إدخال المحكّم،
 * كما يفعل الباك عند غياب بيانات الطلب).
 */
export const humanCriterionScore = (
  application: unknown,
  groupKey: HumanEvaluationGroupKey,
  path: string,
): number | null => {
  if (!isRecord(application)) return null;
  const activity = application['scientificActivity'];

  if (groupKey === 'scientificActivity') {
    if (path === HUMAN_SCORE_LIMITS.combinedActivity) {
      const publishedWorks = activitySourceOf(application, 'publishedWorks');
      const reviewActivities = activitySourceOf(application, 'reviewActivities');
      const fundedResearch = activitySourceOf(application, 'fundedResearch');
      const academic = isRecord(activity) ? activity['academicActivities'] : undefined;
      const bookTranslations = isRecord(academic)
        ? academic['bookTranslations']
        : undefined;
      const bookTranslation = isRecord(academic) ? academic['bookTranslation'] : undefined;
      if (
        publishedWorks === undefined &&
        reviewActivities === undefined &&
        fundedResearch === undefined &&
        bookTranslations === undefined &&
        bookTranslation === undefined
      ) {
        return null;
      }
      return humanCombinedActivityScore({
        publishedWorks,
        reviewActivities,
        fundedResearch,
        bookTranslations,
        bookTranslation,
      });
    }

    const source = activitySourceOf(application, path);
    if (source === undefined) return null;
    switch (path) {
      case 'awardsGrantsPatents':
        return humanAwardsScore(source);
      case 'scientificBodyMembership':
        return humanMembershipScore(source);
      case 'conferenceParticipation':
        return humanConferenceScore(source);
      case 'thesisSupervision':
        return humanThesisSupervisionScore(source);
      default:
        return null;
    }
  }

  if (groupKey === 'communityActivities') {
    if (!isRecord(activity)) return null;
    if (path === 'communityActivitiesSub') {
      const source = activity['communityActivities'];
      return Array.isArray(source) ? humanCommunityActivitiesScore(source) : null;
    }
    if (path === 'administrativePositions') {
      const explicit = activity['administrativePositions'];
      const community = activity['communityActivities'];
      if (explicit === undefined && community === undefined) return null;
      return humanAdministrativePositionsScore(explicit, community);
    }
  }

  return null;
};

/** شرح مختصر لسبب الدرجة المحتسبة — يُعرض للمحكّم أسفل البند/صف البحث. */
export const humanCriterionReason = (
  application: unknown,
  groupKey: HumanEvaluationGroupKey,
  path: string,
): string => {
  const score = humanCriterionScore(application, groupKey, path);
  if (score === null) return '';
  if (groupKey === 'scientificActivity' && path === 'thesisSupervision') {
    const source = activitySourceOf(application, path);
    const wrapped = isRecord(source) ? source['isSupervised'] ?? source : source;
    return `عدد الرسائل = ${humanFlagCount(wrapped)} ← ${score} درجة (درجة لكل رسالة)`;
  }
  return `وفق بيانات الطلب ← ${score} درجة`;
};

/** شرح درجة بحث واحد من جدول المجلس/الدولي — يُعرض للمحكّم داخل صف البحث. */
export const humanResearchReason = (
  entry: unknown,
  fromCouncil: boolean,
): string => {
  const parts = humanResearchDerivedParts(entry, fromCouncil);
  if (!parts) return '';
  if (fromCouncil) {
    const band = isRecord(entry) ? String(entry['councilRatingBand'] ?? '') : '';
    const specialized = humanNormalizeIsSpecialized(
      isRecord(entry) ? entry['isSpecialized'] : undefined,
    );
    return `جدول المجلس الأعلى (تقييم ${band}، مجلة ${specialized ? 'متخصصة' : 'غير متخصصة'}) ← ${parts.total} درجة`;
  }
  const quartile = humanNormalizeQuartile(
    isRecord(entry) ? entry['quartile'] : undefined,
  ).toUpperCase();
  const role = humanNormalizeResearcherRole(
    isRecord(entry) ? entry['researcherRole'] : undefined,
  );
  const specialized = humanNormalizeIsSpecialized(
    isRecord(entry) ? entry['isSpecialized'] : undefined,
  );
  return `الجدول الدولي (${quartile}، ${role || '—'}، مجلة ${specialized ? 'متخصصة' : 'غير متخصصة'}) ← ${parts.total} درجة (بحث ${parts.researchScore} + دور ${parts.researcherRoleScore})`;
};
