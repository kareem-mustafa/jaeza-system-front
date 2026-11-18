/**
 * إعدادات الجوائز السبعة — المصدر الوحيد لخطوات المعالج وعناوين الأقسام.
 * لا تُضاف أي درجات أو ترقيم حرفي في هذه العناوين (تظهر فقط في شاشات التحكيم
 * والاستمارة الرسمية للطباعة).
 */
import { environment } from '../../environments/environment';

export type AwardKindKey =
  | 'superiorityHuman'
  | 'encouragingHuman'
  | 'appreciationHuman'
  | 'superiority'
  | 'encouraging'
  | 'appreciation'
  | 'scientificPublishing';

export type AwardSector = 'human' | 'applied';

export interface AwardStep {
  key: string;
  title: string;
  icon: string;
}

export interface AwardResearchSection {
  /** اسم المصفوفة في الـpayload */
  arrayName: string;
  title: string;
  /** هل القسم موجود في معالج هذه الجائزة؟ */
  enabled: boolean;
  /** هل البطاقة تحتوي حقل دور الباحث؟ */
  hasResearcherRole: boolean;
  /** هل البطاقة تحتوي الربع (Quartile) بدل تقدير المجلس؟ */
  hasQuartile: boolean;
  /** هل البطاقة تحتوي ملف إثبات مطلوب؟ */
  requiresProof: boolean;
}

export interface AwardKindConfig {
  key: AwardKindKey;
  label: string;
  sector: AwardSector;
  /** مسار القائمة في الراوتر */
  routeBase: string;
  api: {
    create: string;
    update: (id: string) => string;
    get: (id: string) => string;
  };
  steps: readonly AwardStep[];
  research: {
    council: AwardResearchSection;
    international: AwardResearchSection;
  };
  /** الحد الأقصى لعدد بطاقات البحث (0 = لا يوجد قسم) */
  maxResearchEntries: number;
  /** هل ملف الإثبات جزء من بطاقة البحث */
  researchProof: boolean;
}

const API = environment.apiUrl;

const PERSONAL_STEP: AwardStep = {
  key: 'personalData',
  title: 'البيانات الشخصية',
  icon: 'fa-solid fa-user',
};

const REVIEW_STEP: AwardStep = {
  key: 'review',
  title: 'المراجعة والتقديم',
  icon: 'fa-solid fa-clipboard-check',
};

const COUNCIL_STEP: AwardStep = {
  key: 'councilResearch',
  title: 'أبحاث المجلس الأعلى للجامعات',
  icon: 'fa-solid fa-landmark',
};

const INTERNATIONAL_STEP: AwardStep = {
  key: 'internationalResearch',
  title: 'الأبحاث الدولية',
  icon: 'fa-solid fa-globe',
};

const HUMAN_ACTIVITY_STEP: AwardStep = {
  key: 'scientificActivity',
  title: 'النشاط العلمي والمجتمعي',
  icon: 'fa-solid fa-flask',
};

const PUBLISHING_STEP: AwardStep = {
  key: 'internationalPublishing',
  title: 'النشر العلمي',
  icon: 'fa-solid fa-chart-line',
};

const APPLIED_ACTIVITY_STEP: AwardStep = {
  key: 'scientificActivity',
  title: 'النشاط العلمي',
  icon: 'fa-solid fa-flask',
};

const disabledSection = (arrayName: string, title: string): AwardResearchSection => ({
  arrayName,
  title,
  enabled: false,
  hasResearcherRole: false,
  hasQuartile: false,
  requiresProof: false,
});

const humanResearch = (apiBase: string, proof: boolean) => ({
  council: {
    arrayName: 'councilApprovedResearch',
    title: 'أبحاث المجلس الأعلى للجامعات',
    enabled: true,
    hasResearcherRole: false,
    hasQuartile: false,
    requiresProof: proof,
  },
  international: {
    arrayName: 'internationalResearchEvaluation',
    title: 'الأبحاث الدولية',
    enabled: true,
    hasResearcherRole: true,
    hasQuartile: true,
    requiresProof: proof,
  },
  apiBase,
});

export const AWARD_KINDS: Readonly<Record<AwardKindKey, AwardKindConfig>> = {
  superiorityHuman: {
    key: 'superiorityHuman',
    label: 'جائزة الجامعة للتفوق — العلوم الإنسانية',
    sector: 'human',
    routeBase: '/applicant/superiority/human/applications',
    api: {
      create: `${API}/superiority/human/applications`,
      update: (id) => `${API}/superiority/human/applications/${id}`,
      get: (id) => `${API}/superiority/human/applications/${id}`,
    },
    steps: [PERSONAL_STEP, COUNCIL_STEP, INTERNATIONAL_STEP, HUMAN_ACTIVITY_STEP, REVIEW_STEP],
    research: humanResearch('superiorityHuman', true),
    maxResearchEntries: 6,
    researchProof: true,
  },
  encouragingHuman: {
    key: 'encouragingHuman',
    label: 'الجائزة التشجيعية — العلوم الإنسانية',
    sector: 'human',
    routeBase: '/applicant/encouraging/human/applications',
    api: {
      create: `${API}/encouraging/human/applications`,
      update: (id) => `${API}/encouraging/human/applications/${id}`,
      get: (id) => `${API}/encouraging/human/applications/${id}`,
    },
    steps: [PERSONAL_STEP, COUNCIL_STEP, INTERNATIONAL_STEP, HUMAN_ACTIVITY_STEP, REVIEW_STEP],
    research: humanResearch('encouragingHuman', true),
    maxResearchEntries: 6,
    researchProof: true,
  },
  appreciationHuman: {
    key: 'appreciationHuman',
    label: 'الجائزة التقديرية — العلوم الإنسانية',
    sector: 'human',
    routeBase: '/applicant/appreciation/human/applications',
    api: {
      create: `${API}/appreciation/human/applications`,
      update: (id) => `${API}/appreciation/human/applications/${id}`,
      get: (id) => `${API}/appreciation/human/applications/${id}`,
    },
    steps: [PERSONAL_STEP, COUNCIL_STEP, INTERNATIONAL_STEP, HUMAN_ACTIVITY_STEP, REVIEW_STEP],
    research: humanResearch('appreciationHuman', true),
    maxResearchEntries: 6,
    researchProof: true,
  },
  superiority: {
    key: 'superiority',
    label: 'جائزة الجامعة للتفوق',
    sector: 'applied',
    routeBase: '/applicant/superiority/general/applications',
    api: {
      create: `${API}/superiority/general/applications`,
      update: (id) => `${API}/superiority/general/applications/${id}`,
      get: (id) => `${API}/superiority/general/applications/${id}`,
    },
    steps: [PERSONAL_STEP, INTERNATIONAL_STEP, PUBLISHING_STEP, APPLIED_ACTIVITY_STEP, REVIEW_STEP],
    research: {
      council: disabledSection('councilApprovedResearch', 'أبحاث المجلس الأعلى للجامعات'),
      international: {
        arrayName: 'internationalResearchEvaluation',
        title: 'الأبحاث الدولية',
        enabled: true,
        hasResearcherRole: true,
        hasQuartile: true,
        requiresProof: false,
      },
    },
    maxResearchEntries: 6,
    researchProof: true,
  },
  encouraging: {
    key: 'encouraging',
    label: 'الجائزة التشجيعية',
    sector: 'applied',
    routeBase: '/applicant/encouraging/general/applications',
    api: {
      create: `${API}/encouraging/general/applications`,
      update: (id) => `${API}/encouraging/general/applications/${id}`,
      get: (id) => `${API}/encouraging/general/applications/${id}`,
    },
    steps: [PERSONAL_STEP, INTERNATIONAL_STEP, PUBLISHING_STEP, APPLIED_ACTIVITY_STEP, REVIEW_STEP],
    research: {
      council: disabledSection('councilApprovedResearch', 'أبحاث المجلس الأعلى للجامعات'),
      international: {
        arrayName: 'internationalResearchEvaluation',
        title: 'الأبحاث الدولية',
        enabled: true,
        hasResearcherRole: true,
        hasQuartile: true,
        requiresProof: false,
      },
    },
    maxResearchEntries: 6,
    researchProof: true,
  },
  appreciation: {
    key: 'appreciation',
    label: 'الجائزة التقديرية',
    sector: 'applied',
    routeBase: '/applicant/appreciation/general/applications',
    api: {
      create: `${API}/appreciation/general/applications`,
      update: (id) => `${API}/appreciation/general/applications/${id}`,
      get: (id) => `${API}/appreciation/general/applications/${id}`,
    },
    steps: [PERSONAL_STEP, PUBLISHING_STEP, APPLIED_ACTIVITY_STEP, REVIEW_STEP],
    research: {
      council: disabledSection('councilApprovedResearch', 'أبحاث المجلس الأعلى للجامعات'),
      international: disabledSection('internationalResearchEvaluation', 'الأبحاث الدولية'),
    },
    maxResearchEntries: 0,
    researchProof: false,
  },
  scientificPublishing: {
    key: 'scientificPublishing',
    label: 'النشر العلمي',
    sector: 'applied',
    routeBase: '/applicant/scientific-publishing/applications',
    api: {
      create: `${API}/scientific-publishing/applications`,
      update: (id) => `${API}/scientific-publishing/applications/${id}`,
      get: (id) => `${API}/scientific-publishing/applications/${id}`,
    },
    steps: [PERSONAL_STEP, PUBLISHING_STEP, REVIEW_STEP],
    research: {
      council: disabledSection('councilApprovedResearch', 'أبحاث المجلس الأعلى للجامعات'),
      international: {
        arrayName: 'journals',
        title: 'النشر العلمي',
        enabled: true,
        hasResearcherRole: true,
        hasQuartile: false,
        requiresProof: false,
      },
    },
    maxResearchEntries: 0,
    researchProof: false,
  },
};

export const awardKind = (key: AwardKindKey): AwardKindConfig => AWARD_KINDS[key];

export const stepIndex = (key: AwardKindKey, stepKey: string): number => {
  const index = AWARD_KINDS[key].steps.findIndex((step) => step.key === stepKey);
  return index === -1 ? 1 : index + 1;
};
