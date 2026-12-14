/*
 * البيانات المرجعية والمرفقات في تفاصيل التحكيم الاستثنائية —
 * منقولة بحذافيرها من صفحات تحكيم المحكّم الست (عام/إنساني × تفوق/تشجيعية/تقديرية)
 * حتى تظهر صفحة الاستثناء بنفس بيانات صفحة المحكّم، والاختلاف في الهيدرز فقط.
 * مصدر البيانات: كائن الطلب المرجعي المرجَع من الباك في تفاصيل التحكيم.
 */

export interface ReferenceFact {
  label: string;
  value: string;
}

export interface ReferenceAttachment {
  name: string;
  url: string;
  type: string;
}

/** تصنيف البيان الإضافي: عدد / اسم / بيان عام — لضبط شكل العرض والتسمية. */
export function detailKind(label: string, value: string): 'count' | 'name' | 'info' {
  const nameLabels = ['نشاط', 'منصب', 'اسم النشاط', 'اسم المنصب'];
  if (nameLabels.includes(String(label || '').trim())) return 'name';
  if (/^\+?\d+$/.test(String(value ?? '').trim())) return 'count';
  return 'info';
}

/* ───────── مساعدات العدّ (نسختان كما في صفحات المحكّم) ـ──────── */

function flagCountGeneral(item: any): number {
  if (!item?.active) return 0;
  const count = Number(item.count);
  return Number.isFinite(count) && count > 0 ? count : 1;
}

function flagCountHuman(flag: any): number {
  if (!flag || flag.active === false) return 0;
  const count = Number(flag.count);
  if (Number.isFinite(count) && count > 0) return count;
  return flag.active === true ? 1 : 0;
}

function countBy(items: any, pick: (item: any) => string): Map<string, number> {
  const counts = new Map<string, number>();
  if (!Array.isArray(items)) return counts;
  for (const item of items) {
    const key = String(pick(item) || '').trim();
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

function pushCountMap(details: ReferenceFact[], counts: Map<string, number>): void {
  for (const [label, count] of counts) {
    if (count > 0) details.push({ label, value: String(count) });
  }
}

function pushCounts(
  details: ReferenceFact[],
  counts: Map<string, number>,
  mapping: ReadonlyArray<readonly [string, string]>,
): void {
  for (const [key, label] of mapping) {
    const count = counts.get(key) ?? 0;
    if (count > 0) details.push({ label, value: String(count) });
  }
}

function pushFlagDetail(details: ReferenceFact[], label: string, flag: any): void {
  const count = flagCountHuman(flag);
  if (count > 0) details.push({ label, value: String(count) });
}

function publicationScopeLabel(scope: any): string {
  const value = String(scope || '').trim();
  const labels: Record<string, string> = {
    international: 'كتب دولية',
    local: 'كتب محلية',
    chapter: 'فصول كتب',
    review: 'مراجعات',
  };
  return labels[value] || '';
}

/* ───────── ثوابت القطاع العام ───────── */

const AWARD_SCOPE_LABELS: Record<string, string> = {
  isGlobal: 'عالمية',
  isRegional: 'إقليمية',
  isLocal: 'محلية',
};

const ITEM_TYPE_LABELS_SUPERIORITY: Record<string, string> = {
  award: 'جوائز',
  grants: 'منح',
  patents: 'براءات اختراع',
  isInternational: 'هيئة علمية دولية',
  isSpecial: 'هيئة علمية متخصصة',
  isLocal: 'هيئة علمية محلية',
  isInternationalConference: 'مؤتمر دولي',
  isLocalConference: 'مؤتمر محلي',
  isOrganizing: 'تنظيم أو رئاسة جلسات',
  isInternationalArtsExhibition: 'معرض فني دولي',
  isLocalArtsExhibition: 'معرض فني محلي',
  internationalPublishing: 'نشر دولي',
  isSupervised: 'إشراف على رسائل',
  isThesis: 'تحكيم رسائل',
  isBook: 'تحكيم كتب',
  isMain: 'باحث رئيسي',
  isParticipant: 'باحث مشارك',
  isCenterOrLab: 'مركز/معمل',
  isUni: 'مشروع جامعي',
  publishedWorks: 'مؤلفات علمية تم نشرها في دور نشر دولية',
  communityActivities: 'أنشطة مجتمعية',
  administrativePositions: 'مناصب إدارية',
};

const ITEM_TYPE_LABELS_GENERAL_EA: Record<string, string> = {
  award: 'جوائز',
  grants: 'منح',
  patents: 'براءات اختراع',
  isInternational: 'هيئة علمية دولية',
  isSpecial: 'هيئة علمية متخصصة',
  isLocal: 'هيئة علمية محلية',
  isInternationalConference: 'مؤتمر دولي',
  isLocalConference: 'مؤتمر محلي',
  isOrganizing: 'تنظيم مؤتمر',
  internationalPublishing: 'نشر دولي',
  isSupervised: 'إشراف على رسائل',
  isThesis: 'تحكيم رسائل',
  isBook: 'تحكيم كتب',
  isPromotionCommittee: 'تحكيم لجان ترقيات',
  isMain: 'باحث رئيسي لمشروع ممول من الأكاديمية أو تمويل دولي',
  isParticipant: 'باحث مشارك لمشروع ممول من الأكاديمية أو دولي',
  isCenterOrLab: 'إنشاء معمل أو مركز بحثي متخصص بالجامعة',
  isUni: 'مشروع ممول من الجامعة',
  publishedWorks: 'مؤلفات علمية تم نشرها في دور نشر دولية',
  communityActivities: 'أنشطة مجتمعية',
  administrativePositions: 'مناصب إدارية',
};

type GeneralKind = 'superiority' | 'encouraging' | 'appreciation';
type HumanKind = 'superiority-human' | 'encouraging-human' | 'appreciation-human';

const GENERAL_KIND_BY_ENTRY: Record<string, GeneralKind> = {
  'superiority-general': 'superiority',
  'encouraging-general': 'encouraging',
  'appreciation-general': 'appreciation',
};

/* ═══════════ القطاع العام: بيانات البنود ═══════════ */

function administrativePositionsOf(application: any): Array<{ title: string; file: string | null }> {
  const positions = application?.scientificActivity?.administrativePositions;
  if (!Array.isArray(positions)) return [];
  return positions.map((p: any) => ({
    title: Array.isArray(p?.title) ? p.title.join('، ') : p?.title || '—',
    file: p?.file || null,
  }));
}

function generalCriterionDetails(
  kind: GeneralKind,
  groupKey: string,
  path: string,
  application: any,
): ReferenceFact[] {
  const activity = application?.scientificActivity || {};
  const details: ReferenceFact[] = [];
  const itemLabels = kind === 'superiority' ? ITEM_TYPE_LABELS_SUPERIORITY : ITEM_TYPE_LABELS_GENERAL_EA;

  if (groupKey === 'scientificActivity') {
    const aa = activity.academicActivities || {};
    const pushFlags = (holder: any, keys: string[]): void => {
      for (const key of keys) {
        const n = flagCountGeneral(holder?.[key]);
        if (n > 0) details.push({ label: itemLabels[key] || key, value: String(n) });
      }
    };
    const pushReviewMerged = (reviewKeys: string[]): void => {
      const mergedReview = Object.fromEntries(
        reviewKeys.map((key) => [
          key,
          flagCountGeneral(activity.reviewActivities?.[key]) >= flagCountGeneral(aa.reviewActivities?.[key])
            ? activity.reviewActivities?.[key]
            : aa.reviewActivities?.[key],
        ]),
      );
      pushFlags(mergedReview, reviewKeys);
    };
    const pushThesisTotal = (): void => {
      const topItem = activity.thesisSupervision?.isSupervised;
      const aaItem = aa.thesisSupervision?.isSupervised;
      const item = flagCountGeneral(topItem) >= flagCountGeneral(aaItem) ? topItem : aaItem;
      const total = flagCountGeneral(item);
      if (total > 0) details.push({ label: 'إجمالي الرسائل', value: String(total) });
    };
    const pushWorksCounts = (): void => {
      const works =
        Array.isArray(activity.publishedWorks) && activity.publishedWorks.length
          ? activity.publishedWorks
          : aa.publishedWorks;
      pushCountMap(details, countBy(works, (entry: any) => publicationScopeLabel(entry?.scope)));
    };
    const reviewKeys =
      kind === 'superiority'
        ? ['isInternational', 'isThesis', 'isBook']
        : ['isInternational', 'isThesis', 'isBook', 'isPromotionCommittee'];

    if (path === 'awardsGrantsPatents') {
      const agp = activity.awardsGrantsPatents || {};
      for (const [scopeKey, scopeLabel] of Object.entries(AWARD_SCOPE_LABELS)) {
        const holder = agp[scopeKey] || {};
        for (const kindKey of ['award', 'grants', 'patents']) {
          const n = flagCountGeneral(holder[kindKey]);
          if (n > 0) details.push({ label: `${itemLabels[kindKey]} ${scopeLabel}`, value: String(n) });
        }
      }
    } else if (path === 'scientificBodyMembership') {
      pushFlags(activity.scientificBodyMembership, ['isInternational', 'isSpecial', 'isLocal']);
    } else if (path === 'conferenceParticipation') {
      pushFlags(activity.conferenceParticipation, [
        'isInternationalConference',
        'isLocalConference',
        'isOrganizing',
      ]);
    } else if (path === 'thesisSupervision') {
      pushThesisTotal();
    } else if (path === 'publishedWorks') {
      pushWorksCounts();
    } else if (path === 'reviewActivities') {
      pushReviewMerged(reviewKeys);
    } else if (path === 'fundedResearch') {
      pushFlags(activity.fundedResearch, ['isMain', 'isParticipant', 'isCenterOrLab', 'isUni']);
    } else if (path === 'academicActivities' && kind === 'encouraging') {
      pushThesisTotal();
      pushWorksCounts();
      pushReviewMerged(reviewKeys);
    } else if (path === 'communityActivities' && kind !== 'appreciation') {
      const list = Array.isArray(activity.communityActivities) ? activity.communityActivities : [];
      for (const item of list) {
        const titles = (Array.isArray(item?.title) ? item.title : [item?.title])
          .map((title: any) => String(title || '').trim())
          .filter(Boolean);
        const count = Number(item?.count);
        const suffix = Number.isFinite(count) && count > 1 ? ` ×${count}` : '';
        for (const title of titles) details.push({ label: 'نشاط', value: `${title}${suffix}` });
      }
    }
    return details;
  }

  if (kind === 'superiority' && groupKey === 'internationalResearchEvaluationScore') {
    const journals = Array.isArray(application?.internationalResearchEvaluation)
      ? application.internationalResearchEvaluation
      : [];
    if (journals.length > 0) details.push({ label: 'عدد الأبحاث الدولية', value: String(journals.length) });
    return details;
  }

  if (kind === 'appreciation' && groupKey === 'communityActivity') {
    const list = Array.isArray(activity.communityActivities) ? activity.communityActivities : [];
    if (path === 'communityActivitySub') {
      for (const item of list) {
        const titles = (Array.isArray(item?.title) ? item.title : [item?.title])
          .map((title: any) => String(title || '').trim())
          .filter(Boolean);
        const count = Number(item?.count);
        const suffix = Number.isFinite(count) && count > 1 ? ` ×${count}` : '';
        for (const title of titles) details.push({ label: 'نشاط', value: `${title}${suffix}` });
      }
    } else if (path === 'administrativePositions') {
      for (const position of administrativePositionsOf(application)) {
        if (position?.title && position.title !== '—') details.push({ label: 'منصب', value: position.title });
      }
    }
    return details;
  }

  return [];
}

/* ═══════════ القطاع الإنساني: بيانات البنود ═══════════ */

function humanCombinedDetails(details: ReferenceFact[], activity: any): void {
  const scopes = countBy(activity.publishedWorks, (work: any) => String(work?.scope || '').trim());
  pushCounts(details, scopes, [
    ['international', 'كتب دولية'],
    ['local', 'كتب محلية'],
    ['chapter', 'فصول كتب'],
    ['review', 'مراجعات'],
  ]);

  const review = activity.reviewActivities || {};
  pushFlagDetail(details, 'تحكيم دولي', review.isInternational);
  pushFlagDetail(details, 'تحكيم محلي', review.isLocal);
  pushFlagDetail(details, 'تحكيم رسائل', review.isThesis);
  pushFlagDetail(details, 'تحكيم كتب', review.isBook);
  pushFlagDetail(details, 'لجان ترقيات', review.isPromotionCommittee);

  const funded = activity.fundedResearch || {};
  pushFlagDetail(details, 'باحث رئيسي في مشروع ممول من الأكاديمية أو تمويل دولي', funded.isMain);
  pushFlagDetail(details, 'باحث مشارك في مشروع ممول من الأكاديمية', funded.isParticipant);
  pushFlagDetail(details, 'باحث مشارك في مشروع ممول من الجامعة', funded.isUni);
  pushFlagDetail(details, 'مركز/معمل بحثي', funded.isCenterOrLab);

  const translations = activity.academicActivities?.bookTranslations;
  if (Array.isArray(translations) && translations.length > 0) {
    details.push({ label: 'ترجمات كتب', value: String(translations.length) });
  }
}

function communityTitlesOf(list: any[]): ReferenceFact[] {
  const details: ReferenceFact[] = [];
  for (const item of list) {
    const titles = (Array.isArray(item?.title) ? item.title : [item?.title])
      .map((title: any) => String(title || '').trim())
      .filter(Boolean)
      .filter((title: string) => title !== 'مناصب إدارية');
    const count = Number(item?.count);
    const suffix = Number.isFinite(count) && count > 1 ? ` ×${count}` : '';
    for (const title of titles) details.push({ label: 'نشاط', value: `${title}${suffix}` });
  }
  return details;
}

function humanCriterionDetails(
  kind: HumanKind,
  groupKey: string,
  path: string,
  application: any,
): ReferenceFact[] {
  const activity = application?.scientificActivity || {};
  const details: ReferenceFact[] = [];

  if (groupKey === 'scientificActivity') {
    if (path === 'awardsGrantsPatents') {
      const group = activity.awardsGrantsPatents || {};
      const scopes = [
        { key: 'isGlobal', label: 'دولية' },
        { key: 'isRegional', label: 'إقليمية' },
        { key: 'isLocal', label: 'محلية' },
      ];
      const kinds = [
        { key: 'award', label: 'جوائز' },
        { key: 'grants', label: 'منح' },
        { key: 'patents', label: 'براءات اختراع' },
      ];
      for (const scope of scopes) {
        for (const itemKind of kinds) {
          const count = flagCountHuman(group?.[scope.key]?.[itemKind.key]);
          if (count > 0) details.push({ label: `${itemKind.label} ${scope.label}`, value: String(count) });
        }
      }
    } else if (path === 'scientificBodyMembership') {
      const membership = activity.scientificBodyMembership || {};
      pushFlagDetail(details, 'هيئة تحرير دولية', membership.isInternational);
      pushFlagDetail(details, 'جمعية علمية متخصصة', membership.isSpecial);
      pushFlagDetail(details, 'هيئة تحرير محلية', membership.isLocal);
    } else if (path === 'conferenceParticipation') {
      const conf = activity.conferenceParticipation || {};
      pushFlagDetail(details, 'حضور مؤتمر دولي بإلقاء بحث', conf.isInternationalConference);
      pushFlagDetail(details, 'حضور مؤتمر محلي بإلقاء بحث', conf.isLocalConference);
      pushFlagDetail(details, 'مشاركة في تنظيم مؤتمر أو ورشة عمل علمية أو رئاسة جلسات', conf.isParticipatingConference);
      pushFlagDetail(details, 'معرض فني دولي', conf.isInternationalArtsExhibition);
      pushFlagDetail(details, 'معرض فني محلي', conf.isLocalArtsExhibition);
    } else if (path === 'thesisSupervision') {
      const count = flagCountHuman(activity.thesisSupervision?.isSupervised);
      if (count > 0) details.push({ label: 'رسائل مشرف عليها', value: String(count) });
    } else if (path === 'communityActivities' && kind === 'encouraging-human') {
      const list = Array.isArray(activity.communityActivities) ? activity.communityActivities : [];
      details.push(...communityTitlesOf(list));
    } else if (
      (kind === 'superiority-human' && path === 'combinedGroupScore') ||
      (kind === 'encouraging-human' &&
        (path === 'publishedWorks_reviewActivities_fundedResearch_bookTranslation' ||
          path === 'publishedWorks_reviewActivities_thesisSupervision')) ||
      (kind === 'appreciation-human' && path === 'publishedWorks_reviewActivities_fundedResearch_bookTranslation')
    ) {
      humanCombinedDetails(details, activity);
    }
    return details;
  }

  if (kind === 'superiority-human' && groupKey === 'block6') {
    const community = Array.isArray(activity.communityActivities) ? activity.communityActivities : [];
    details.push(...communityTitlesOf(community));

    const positions = Array.isArray(activity.administrativePositions) ? activity.administrativePositions : [];
    for (const item of positions) {
      const position = String(item?.title || item?.administrativePosition || '').trim();
      if (position) details.push({ label: 'منصب', value: position });
    }

    const legacy: ReadonlyArray<readonly [string, string]> = [
      ['studyPrograms', 'البرامج الدراسية'],
      ['nationalProjects', 'المشروعات القومية'],
      ['caravansConsultations', 'القوافل والاستشارات'],
      ['communityPrograms', 'البرامج المجتمعية'],
      ['charitableAssociations', 'الجمعيات الخيرية'],
      ['publicServiceWorks', 'الخدمات العامة'],
      ['qualityActivities', 'أنشطة الجودة'],
      ['studentCommunityActivities', 'الأنشطة الطلابية'],
      ['administrativePositions', 'المناصب الإدارية'],
    ];
    const legacyValues = new Map<string, number>();
    for (const [key] of legacy) {
      const value = Number(activity[key]);
      if (Number.isFinite(value) && value > 0) legacyValues.set(key, value);
    }
    pushCounts(details, legacyValues, legacy);
    return details;
  }

  if ((kind === 'encouraging-human' || kind === 'appreciation-human') && groupKey === 'communityActivities') {
    const list = Array.isArray(activity.communityActivities) ? activity.communityActivities : [];
    if (path === 'communityActivitiesSub') {
      details.push(...communityTitlesOf(list));
    } else if (path === 'administrativePositions') {
      for (const item of list) {
        const position = String(item?.administrativePosition || '').trim();
        if (position) details.push({ label: 'منصب', value: position });
      }
    }
    return details;
  }

  return [];
}

/* ═══════════ الواجهة الموحدة ═══════════ */

export function criterionDetailsFor(
  entryKey: string | null | undefined,
  groupKey: string,
  path: string,
  application: any,
): ReferenceFact[] {
  const general = entryKey ? GENERAL_KIND_BY_ENTRY[entryKey] : undefined;
  if (general) return generalCriterionDetails(general, groupKey, path, application || {});
  if (entryKey === 'superiority-human' || entryKey === 'encouraging-human' || entryKey === 'appreciation-human') {
    return humanCriterionDetails(entryKey, groupKey, path, application || {});
  }
  return [];
}

/** الكمية المحتسبة من الطلب لبعض البنود (القطاع العام فقط — كما في صفحات المحكّم). */
export function quantityFor(
  entryKey: string | null | undefined,
  groupKey: string,
  path: string,
  application: any,
): number | null {
  if (!entryKey || !GENERAL_KIND_BY_ENTRY[entryKey]) return null;
  if (groupKey === 'scipScore') {
    if (path === 'hindexScore') {
      const val = application?.internationalPublishing?.hIndex;
      return typeof val === 'number' ? val : null;
    }
    if (path === 'citationsScore') {
      const val = application?.internationalPublishing?.citations;
      return typeof val === 'number' ? val : null;
    }
  }
  return null;
}

/** تفاصيل بحث إضافية توضّح بياناته (القطاع الإنساني — كما في صفحات المحكّم). */
export function researchDetailsFor(
  entryKey: string | null | undefined,
  entry: any,
): ReferenceFact[] {
  if (!entry) return [];
  if (entryKey !== 'superiority-human' && entryKey !== 'encouraging-human' && entryKey !== 'appreciation-human') {
    return [];
  }
  const details: ReferenceFact[] = [];
  const year = entry.publishDate ? new Date(entry.publishDate).getFullYear() : null;
  if (year) details.push({ label: 'سنة النشر', value: String(year) });
  if (entry.pageCountFrom || entry.pageCountTo) {
    details.push({
      label: 'الصفحات',
      value: `${entry.pageCountFrom || '—'} – ${entry.pageCountTo || '—'}`,
    });
  }
  if (entry.impactFactor !== null && entry.impactFactor !== undefined && entry.impactFactor !== '') {
    details.push({ label: 'معامل التأثير', value: String(entry.impactFactor) });
  }
  if (entry.isScopusIndexed !== undefined && entry.isScopusIndexed !== null) {
    details.push({
      label: 'الفهرسة الدولية (Scopus/WOS)',
      value: entry.isScopusIndexed ? 'مفهرس' : 'غير مفهرس',
    });
  }
  if (entry.isSpecialized !== undefined && entry.isSpecialized !== null) {
    details.push({ label: 'نوع المجلة', value: entry.isSpecialized ? 'متخصصة' : 'غير متخصصة' });
  }
  if (entry.journal_ISSN) details.push({ label: 'ISSN', value: String(entry.journal_ISSN) });
  if (entry.DOIFactor) details.push({ label: 'DOI', value: String(entry.DOIFactor) });
  return details;
}

/** عنوان البحث كما في صفوف تحكيم المحكّم. */
export function researchTitleFor(entry: any): string | null {
  if (!entry) return null;
  const title = entry.researchTitle || entry.journalTitle || entry.title;
  return title ? String(title) : null;
}

function quartileBadge(quartile: string | null | undefined): string {
  if (!quartile) return '';
  return String(quartile).toUpperCase();
}

function councilBandLabel(band: string | null | undefined): string {
  return band ? `تقييم ${band}` : '—';
}

function specializedLabel(entry: { isSpecialized?: boolean | null }): string {
  if (entry?.isSpecialized === true) return 'متخصصة';
  if (entry?.isSpecialized === false) return 'غير متخصصة';
  return 'غير محدد';
}

function researcherRoleLabel(role: string | null | undefined): string {
  if (!role) return '—';
  const labels: Record<string, string> = {
    'وحيد': 'الباحث الوحيد',
    'مراسل': 'الباحث المراسل',
    'مشارك': 'مشارك',
  };
  return labels[role] ?? role;
}

/** سطر تعريف البحث أسفل عنوانه (القطاع الإنساني كما في صفحة المحكّم). */
export function researchHintFor(entryKey: string | null | undefined, entry: any, sourceGroupKey: string): string {
  if (!entry) return '';
  if (entryKey === 'superiority-human' || entryKey === 'encouraging-human' || entryKey === 'appreciation-human') {
    const isCouncil = sourceGroupKey === 'councilApproved';
    const parts = [
      entry.journalTitle || '—',
      isCouncil ? councilBandLabel(entry.councilRatingBand) : quartileBadge(entry.quartile) || '—',
      specializedLabel(entry),
    ];
    if (entry.researcherRole) parts.push(researcherRoleLabel(entry.researcherRole));
    return parts.join(' · ');
  }
  const title = researchTitleFor(entry);
  const journal = entry.journalTitle ? String(entry.journalTitle) : '';
  return journal && journal !== title ? journal : '';
}

/* ═══════════ المرفقات ═══════════ */

const HUMAN_ATTACHMENT_TYPE_LABELS: Record<string, string> = {
  communityActivities: 'نشاط مجتمعي',
  administrativePositions: 'منصب إداري',
  academicActivities: 'أنشطة أكاديمية',
  publishedWorks: 'مؤلف علمي',
  bookTranslations: 'ترجمة كتاب',
  scientificActivity: 'نشاط علمي',
  thesisSupervision: 'إشراف رسائل',
  awardsGrantsPatents: 'جوائز ومنح وبراءات',
  scientificBodyMembership: 'عضوية هيئة علمية',
  conferenceParticipation: 'مشاركة مؤتمر',
  reviewActivities: 'تحكيم علمي',
  fundedResearch: 'بحث ممول',
};

export function normalizeAttachments(
  entryKey: string | null | undefined,
  application: any,
): ReferenceAttachment[] {
  const raw = application?.attachments;
  if (!Array.isArray(raw)) return [];

  const general = entryKey ? GENERAL_KIND_BY_ENTRY[entryKey] : undefined;
  if (general) {
    const itemLabels = general === 'superiority' ? ITEM_TYPE_LABELS_SUPERIORITY : ITEM_TYPE_LABELS_GENERAL_EA;
    return raw
      .filter((att: any) => att && att.url)
      .map((att: any) => {
        const name =
          general === 'appreciation'
            ? String(att.fileName || att.category || 'ملف')
            : String(att.originalName || att.category || 'ملف');
        let type: string;
        if (att.kind === 'research') {
          const label = `بحث ${(att.entryIndex ?? 0) + 1}`;
          type = att.researchTitle ? `${label} - ${att.researchTitle}` : label;
        } else {
          type = itemLabels[att.itemType || ''] || att.category || '';
        }
        return { name, url: String(att.url || ''), type };
      });
  }

  return raw
    .filter((att: any) => att && (att.url || att.fileName))
    .map((att: any) => ({
      name: String(att.fileName || att.displayName || att.originalName || 'ملف'),
      url: String(att.url || ''),
      type:
        HUMAN_ATTACHMENT_TYPE_LABELS[String(att.itemType || '')] ||
        String(att.label || att.category || 'مرفق'),
    }));
}

/** كارت الأنشطة المجتمعية والمناصب (التفوق العام فقط — كما في صفحة المحكّم). */
export function communityCardData(application: any): {
  activities: Array<{ title: string; count: number | null; file: string | null }>;
  positions: Array<{ title: string; file: string | null }>;
} {
  const activitiesRaw = application?.scientificActivity?.communityActivities;
  const activities = Array.isArray(activitiesRaw)
    ? activitiesRaw.map((a: any) => ({
        title: Array.isArray(a?.title) ? a.title.join('، ') : a?.title || '—',
        count: typeof a?.count === 'number' ? a.count : null,
        file: a?.file || null,
      }))
    : [];
  return { activities, positions: administrativePositionsOf(application) };
}
