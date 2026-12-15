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
  AWARD_SCORING,
  COUNCIL_SCORE_TABLE,
  INTERNATIONAL_SCORE_TABLE,
  SUPERIORITY_HUMAN_INTERNATIONAL_SCORE_TABLE,
} from './award-scoring.config';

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

/** الحد الأقصى لبند تصحيح مجدول في AWARD_SCORING. */
export const scoreMaxOf = (kind: AwardKindKey, scoringKey: string): number | undefined => {
  const config = AWARD_SCORING[kind];
  if (!config) return undefined;
  for (const section of config.sections) {
    const item = section.items.find((entry) => entry.key === scoringKey);
    if (item) return item.max;
  }
  return undefined;
};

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

/** كيف تُحتسب درجة كل بند — لكل جائزة ومفتاح تصحيح. */
const DETAIL_TEXT: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  superiority: {
    hindexScore: 'درجة واحدة لكل درجة H-index، بحد أقصى 20 درجة.',
    citationsScore: 'درجة واحدة لكل 50 استشهاداً كاملاً، بحد أقصى 15 درجة.',
    awardsGrantsPatents:
      'دولي=درجتان لكل عنصر، إقليمي=درجة، محلي=نصف درجة؛ لا تُحتسب جوائز النشر العلمي الجامعية، وتُستبعد براءات الاختراع بلا جهة إصدار. بحد أقصى 6 درجات.',
    scientificBodyMembership:
      'هيئة تحرير مجلة دولية مفهرسة في Scopus/WOS=درجة، عضوية جمعية علمية متخصصة=درجة، هيئة تحرير مجلة محلية=نصف درجة. بحد أقصى 4 درجات.',
    conferenceParticipation:
      'حضور مؤتمر دولي=درجة، حضور مؤتمر محلي=نصف درجة، تنظيم مؤتمر/ورشة أو رئاسة جلسات=نصف درجة. بحد أقصى 4 درجات.',
    thesisSupervision: 'درجة لكل 3 رسائل ماجستير أو دكتوراه. بحد أقصى 4 درجات.',
    publishedWorks:
      'كتاب دولي=درجتان، كتاب محلي=درجة، فصل من كتاب=نصف درجة، بحث مرجعي (Review)=نصف درجة. بحد أقصى 3 درجات.',
    reviewActivities:
      'نصف درجة لكل تحكيم في مجلة مفهرسة في Scopus/WOS، ونصف درجة لكل تحكيم رسالة علمية أو كتاب. بحد أقصى 3 درجات.',
    fundedResearch:
      'باحث رئيسي لمشروع ممول من الأكاديمية أو تمويل دولي=درجة، باحث مشارك=نصف درجة، إنشاء مركز أو معمل بحثي متخصص=درجتان لكل واحد. بحد أقصى 6 درجات.',
    communityActivities:
      'درجة لكل نشاط مختلف (برامج دراسية، مشاريع قومية، قوافل، عضوية لجان، استشارات وخدمات مجتمعية، جمعيات خيرية، أعمال إنشائية، جودة، أنشطة جامعية، ومناصب إدارية). بحد أقصى 5 درجات للبند كله.',
  },
  encouraging: {
    hindexScore: 'درجة ونصف لكل درجة H-index، بحد أقصى 20 درجة.',
    citationsScore: 'درجة واحدة لكل 25 استشهاداً كاملاً، بحد أقصى 15 درجة.',
    awardsGrantsPatents:
      'دولي=درجتان لكل عنصر، إقليمي=درجة، محلي=نصف درجة؛ لا تُحتسب جوائز النشر العلمي الجامعية، وتُستبعد براءات الاختراع بلا جهة إصدار. بحد أقصى 5 درجات.',
    scientificBodyMembership:
      'هيئة تحرير دولية مفهرسة في Scopus/WOS=درجة، عضوية جمعية علمية متخصصة=نصف درجة، هيئة نشر/تحرير محلية=نصف درجة. بحد أقصى 5 درجات.',
    conferenceParticipation:
      'حضور مؤتمر دولي بإلقاء بحث=درجة، محلي=نصف درجة، تنظيم مؤتمر/ورشة أو رئاسة جلسات=نصف درجة (آخر 5 سنوات). بحد أقصى 5 درجات.',
    academicActivities:
      'بند مجمّع (إشراف + مؤلفات + تحكيم): مؤلف دولي=درجتان ومحلي=درجة وفصل من كتاب=نصف درجة وبحث مرجعي=نصف درجة؛ الإشراف=درجة لكل رسالتين؛ تحكيم مجلة مفهرسة في Scopus/WOS=نصف درجة لكل تحكيم. بحد أقصى 5 درجات للبند كله.',
    fundedResearch:
      'باحث رئيسي لمشروع ممول من الأكاديمية أو تمويل دولي=درجة، باحث مشارك=نصف درجة، إنشاء مركز أو معمل بحثي=درجة لكل واحد. بحد أقصى 5 درجات.',
    communityActivities:
      'درجة لكل نشاط مختلف (برامج دراسية، مشاريع قومية، برامج ذات مردود مجتمعي، قوافل، استشارات وخدمات مجتمعية، جمعيات خيرية ومنظمات مجتمع مدني، أعمال إنشائية، جودة، أنشطة جامعية، ومناصب إدارية). بحد أقصى 5 درجات للبند كله.',
  },
  appreciation: {
    hindexScore: 'درجة واحدة لكل درجة H-index، بحد أقصى 25 درجة.',
    citationsScore: 'درجة واحدة لكل 100 استشهاد، بحد أقصى 15 درجة.',
    awardsGrantsPatents:
      'دولي=درجتان لكل عنصر، إقليمي=درجة، محلي=نصف درجة؛ لا تُحتسب جوائز النشر العلمي الجامعية، وتُستبعد براءات الاختراع بلا جهة إصدار. بحد أقصى 5 درجات.',
    scientificBodyMembership:
      'هيئة تحرير مجلة دولية مفهرسة في Scopus/WOS=درجة، عضوية جمعية علمية متخصصة=درجة، هيئة تحرير مجلة محلية=نصف درجة. بحد أقصى 5 درجات.',
    conferenceParticipation:
      'حضور مؤتمر دولي=درجة، حضور مؤتمر محلي=نصف درجة، تنظيم مؤتمر/ورشة أو رئاسة جلسات=نصف درجة. بحد أقصى 5 درجات.',
    thesisSupervision: 'درجة لكل 3 رسائل ماجستير أو دكتوراه. بحد أقصى 5 درجات.',
    publishedWorks:
      'كتاب دولي=درجتان، كتاب محلي=درجة، فصل من كتاب=نصف درجة، بحث مرجعي (Review)=نصف درجة. بحد أقصى 5 درجات.',
    reviewActivities:
      'نصف درجة لكل تحكيم في مجلة مفهرسة في Scopus/WOS، ونصف درجة لكل تحكيم رسالة علمية أو كتاب أو لجنة علمية. بحد أقصى 5 درجات.',
    fundedResearch:
      'باحث رئيسي لمشروع ممول من الأكاديمية أو تمويل دولي=درجة ونصف، باحث مشارك=درجة، مشروع ممول من الجامعة=نصف درجة، إنشاء معمل أو مركز بحثي متخصص=درجتان لكل واحد. بحد أقصى 10 درجات.',
    communityActivitySub:
      'درجة واحدة عن كل نشاط مختلف (برامج دراسية، مشاريع قومية، قوافل، استشارات وخدمات مجتمعية، جمعيات خيرية، أعمال إنشائية، جودة، أنشطة جامعية...). بحد أقصى 15 درجة ضمن قسم الأنشطة الإدارية والمجتمعية (20 درجة).',
    administrativePositions:
      'حسب المنصب: رئيس/نائب رئيس جامعة أو منصب مرموق خارج الجامعة=5 درجات، عميد كلية أو وكيل=4 درجات، رئيس قسم أو مدير برنامج أكاديمي=3 درجات. بحد أقصى 5 درجات.',
  },
  superiorityHuman: {
    awardsGrantsPatents:
      'دولي=درجتان لكل عنصر، إقليمي=درجة، محلي=نصف درجة. بحد أقصى 7 درجات.',
    scientificBodyMembership:
      'هيئة تحرير مجلة دولية مفهرسة في Scopus/WOS=درجة، عضوية جمعية علمية متخصصة=نصف درجة، هيئة نشر/تحرير محلية=نصف درجة. بحد أقصى 7 درجات.',
    conferenceParticipation:
      'حضور مؤتمر دولي بإلقاء بحث=درجة، مؤتمر محلي=نصف درجة، تنظيم مؤتمر/ورشة أو رئاسة جلسات=نصف درجة، معرض فني (دولي/محلي)=نصف درجة للعنصر. بحد أقصى 7 درجات.',
    thesisSupervision: 'درجة لكل رسالة ماجستير أو دكتوراه مُشرَف عليها. بحد أقصى 7 درجات.',
    combinedGroupScore:
      'بند مجمّع (مؤلفات + تحكيم + مشروعات ممولة + تحقيق وترجمة): كتاب دولي=درجتان ومحلي=درجة وفصل من كتاب=درجة؛ تحكيم دولي أو لجان ترقيات=درجة وتحكيم محلي/رسالة/كتاب=نصف درجة؛ تحقيق وترجمة كتاب=3 درجات للكتاب؛ مشروع ممول: رئيسي=درجتان ومشارك=درجة ومشروع جامعي=نصف درجة. بحد أقصى 7 درجات للبند كله.',
    block6:
      'بند مجمّع مجتمعي/إداري: إعداد وتنفيذ البرامج الدراسية=درجتان، المشاريع القومية=3 درجات، استشارات وخدمات مجتمعية وثقافية=درجتان، برامج ذات مردود مجتمعي=درجتان، الاشتراك في جمعيات خيرية=درجتان، الأعمال الإنشائية=درجتان، مدير وحدة الجودة=3 درجات، رئيس معيار=درجتان، عضو بأحد المعايير=درجة، أنشطة طلابية ومجتمعية=درجتان؛ سلّم المناصب الإدارية: 5 درجات: رئيس جامعة / نائب رئيس جامعة / مناصب مرموقة — 4 درجات: عميد كلية / وكيل كلية — 3 درجات: رئيس قسم / مدير برنامج أكاديمي. بحد أقصى 10 درجات للبند كله.',
  },
  encouragingHuman: {
    awardsGrantsPatents:
      'دولي=درجتان لكل عنصر، إقليمي=درجة، محلي=نصف درجة؛ لا تُحتسب جوائز النشر العلمي الجامعية. بحد أقصى 5 درجات.',
    scientificBodyMembership:
      'هيئة تحرير مجلة دولية مفهرسة في Scopus/WOS=درجة، عضوية جمعية علمية متخصصة=نصف درجة، هيئة نشر محلية=نصف درجة. بحد أقصى 5 درجات.',
    conferenceParticipation:
      'مؤتمر دولي بإلقاء بحث=درجة، مؤتمر محلي=نصف درجة، تنظيم مؤتمر/ورشة أو رئاسة جلسات=نصف درجة، معرض فني=نصف درجة (آخر 5 سنوات). بحد أقصى 10 درجات.',
    academicActivities:
      'بند مجمّع (إشراف + مؤلفات + تحكيم + تحقيق وترجمة): إشراف=درجة لكل رسالة؛ كتاب دولي=درجتان ومحلي=درجة وفصل=درجة؛ تحكيم دولي Scopus/WOS=درجة ومحلي متخصصة=نصف درجة ورسالة/كتاب=نصف درجة ولجان ترقيات=درجة؛ تحقيق وترجمة كتاب=3 درجات. بحد أقصى 10 درجات للبند كله (آخر 5 سنوات).',
    fundedResearch:
      'باحث رئيسي لمشروع ممول من الأكاديمية أو تمويل دولي=درجتان، باحث مشارك=درجة، مشارك في مشروع ممول من الجامعة=نصف درجة، إنشاء مركز/معمل بحثي=درجتان لكل واحد. بحد أقصى 5 درجات.',
    communityActivities:
      'حسب نوع النشاط: إعداد وتنفيذ البرامج الدراسية=درجتان، المشاريع القومية=3 درجات، استشارات وخدمات مجتمعية وثقافية=درجتان، برامج ذات مردود مجتمعي=درجتان، الاشتراك في جمعيات خيرية=درجتان، الأعمال الإنشائية=درجتان، مدير وحدة الجودة=3 درجات، رئيس معيار=درجتان، عضو بأحد المعايير=درجة، أنشطة طلابية ومجتمعية=درجتان؛ سلّم المناصب الإدارية: 5 درجات: رئيس جامعة / نائب رئيس جامعة / مناصب مرموقة — 4 درجات: عميد كلية / وكيل كلية — 3 درجات: رئيس قسم / مدير برنامج أكاديمي. بحد أقصى 5 درجات للبند كله.',
  },
  appreciationHuman: {
    awardsGrantsPatents:
      'جائزة/منحة عالمية أو براءة اختراع=درجتان، إقليمية=درجة، محلية=نصف درجة (لا تُحتسب جوائز الجامعة للنشر العلمي). بحد أقصى 5 درجات.',
    scientificBodyMembership:
      'هيئة تحرير مجلة دولية مفهرسة في Scopus/WOS=درجة، عضوية جمعية علمية متخصصة=نصف درجة. بحد أقصى 5 درجات.',
    conferenceParticipation:
      'حضور مؤتمر دولي بإلقاء بحث=درجة، مؤتمر محلي بإلقاء بحث=نصف درجة، تنظيم مؤتمر/ورشة أو رئاسة جلسات=نصف درجة، معرض فني=نصف درجة. بحد أقصى 5 درجات.',
    thesisSupervision:
      'درجة لكل رسالة علمية (ماجستير أو دكتوراه). بحد أقصى 15 درجة.',
    combinedGroupScore:
      'بند مجمّع (مؤلفات + تحكيم + مشروعات ممولة + تحقيق وترجمة): كتاب دولي=درجتان ومحلي=درجة وفصل من كتاب=درجة وبحث مرجعي (Review)=نصف درجة؛ تحكيم دولي Scopus/WOS=درجة ومحلي متخصصة=نصف درجة ورسالة/كتاب=نصف درجة ولجان ترقيات=درجة؛ مشروع ممول: رئيسي=درجتان ومشارك=درجة وجامعي=نصف درجة؛ تحقيق وترجمة كتاب=3 درجات. بحد أقصى 10 درجات للبند كله.',
    communityActivities:
      'حسب نوع النشاط: إعداد وتنفيذ برامج دراسية=درجتان، مشاريع قومية=3 درجات، استشارات وخدمات مجتمعية=درجتان، برامج ذات مردود مجتمعي=درجتان، جمعيات خيرية والمجتمع المدني=درجتان، أعمال إنشائية=درجتان، رئيس معيار=درجتان، عضو معيار=درجة، أنشطة طلابية ومجتمعية=درجتان، مدير وحدة الجودة بالكلية=3 درجات. بحد أقصى 20 درجة.',
    administrativePositions:
      'سلّم المناصب الإدارية: 5 درجات: رئيس جامعة / نائب رئيس جامعة / مناصب مرموقة — 4 درجات: عميد كلية / وكيل كلية — 3 درجات: رئيس قسم / مدير برنامج أكاديمي. بحد أقصى 5 درجات.',
  },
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
    thesisSupervision: 'academicActivities',
    reviewActivities: 'academicActivities',
    publishedWorks: 'academicActivities',
    bookTranslations: 'academicActivities',
    administrativePositions: 'communityActivities',
  },
  appreciationHuman: {
    reviewActivities: 'combinedGroupScore',
    fundedResearch: 'combinedGroupScore',
    publishedWorks: 'combinedGroupScore',
    bookTranslations: 'combinedGroupScore',
  },
  scientificPublishing: {},
};

const detailOf = (kind: AwardKindKey, scoringKey: string): string =>
  DETAIL_TEXT[kind]?.[scoringKey] ?? '';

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
  return {
    points: hint.points,
    detail: detailOf(kind, categoryKey),
    upload: uploadOf(scoringKey),
  };
};

/** جدول المجلس الأعلى كنص (من COUNCIL_SCORE_TABLE). */
const councilTableText = (): string =>
  COUNCIL_SCORE_TABLE.map(
    (row) => `نطاق ${row.band}: متخصصة=${row.specialized}، غير متخصصة=${row.general}`,
  ).join('؛ ');

/** جدول الأبحاث الدولية كنص (من INTERNATIONAL_SCORE_TABLE). */
const internationalTableText = (): string => {
  const roleLabels: Readonly<Record<string, string>> = {
    single: 'وحيد',
    corresponding: 'مراسل',
    participant: 'مشارك',
  };
  return (Object.entries(INTERNATIONAL_SCORE_TABLE) as unknown as Array<[string, Record<string, [number, number]>]>)
    .map(([quartile, roles]) =>
      `${quartile.toUpperCase()}: ` +
      Object.entries(roles)
        .map(([role, [specialized, general]]) => `${roleLabels[role]} متخصصة=${specialized}/غير متخصصة=${general}`)
        .join('، '),
    )
    .join('؛ ');
};

/** جدول الأبحاث الدولية المناسب للجائزة: الكسري للتفوق الإنساني، والصحيح لغيره. */
const internationalTableTextFor = (kind: AwardKindKey): string =>
  kind === 'superiorityHuman' ? superiorityHumanInternationalTableText() : internationalTableText();

/** جدول الأبحاث الدولية لاستمارة التفوق الإنساني (القيم الناتجة شاملة دور الباحث). */
const superiorityHumanInternationalTableText = (): string =>
  (
    Object.entries(SUPERIORITY_HUMAN_INTERNATIONAL_SCORE_TABLE) as unknown as Array<
      [string, Record<string, [number, number]>]
    >
  )
    .map(([quartile, roles]) =>
      `${quartile.toUpperCase()}: ` +
      Object.entries(roles)
        .map(
          ([role, [specialized, general]]) =>
            `${role} متخصصة=${specialized}/غير متخصصة=${general}`,
        )
        .join('، '),
    )
    .join('؛ ');

const researchHints = (kind: AwardKindKey): Pick<AwardFieldHints, 'councilResearch' | 'internationalResearch'> => {
  const council: ScoreHint = {
    points:
      kind === 'superiorityHuman'
        ? 'حتى 20 درجة (بحد أقصى 4 أبحاث)'
        : kind === 'encouragingHuman'
          ? 'ضمن حتى 60 درجة للنشر العلمي'
          : kind === 'appreciationHuman'
            ? 'ضمن حتى 35 درجة للنشر العلمي (بحد أقصى 7 أبحاث إجمالًا)'
            : 'ضمن حتى 40 درجة للنشر العلمي',
    detail:
      kind === 'superiorityHuman'
        ? `درجة كل بحث من جدول المجلس الأعلى (${councilTableText()})، لأبحاث آخر 5 سنوات، بحد أقصى 4 أبحاث ويُطبَّق حد القسم 20 درجة.`
        : kind === 'appreciationHuman'
          ? `درجة كل بحث من جدول المجلس الأعلى (${councilTableText()})، لأبحاث آخر 5 سنوات، بحد أقصى 7 أبحاث إجمالًا (مجلس + دولي) وبحد قسم 35 درجة.`
          : `درجة كل بحث من جدول المجلس الأعلى (${councilTableText()})، لأبحاث آخر 5 سنوات، ويُطبَّق حد القسم الموضح في الشارة.`,
    upload: UPLOAD_TEXT['research'],
  };

  const international: ScoreHint = {
    points:
      kind === 'superiority'
        ? 'حتى 30 درجة (بحد أقصى 5 أبحاث)'
        : kind === 'encouraging'
          ? 'حتى 35 درجة (آخر 5 سنوات، بحد أقصى 5 أبحاث)'
          : kind === 'superiorityHuman'
            ? 'حتى 35 درجة (آخر 5 سنوات، بحد أقصى 5 أبحاث)'
            : kind === 'encouragingHuman'
              ? 'ضمن حتى 60 درجة للنشر العلمي (آخر 5 سنوات)'
              : kind === 'appreciationHuman'
                ? 'ضمن حتى 35 درجة للنشر العلمي (آخر 5 سنوات، بحد أقصى 7 أبحاث إجمالًا)'
                : 'ضمن حتى 40 درجة للنشر العلمي (آخر 5 سنوات)',
    detail:
      kind === 'superiority'
        ? 'درجة الربع لكل بحث: Q1=4، Q2=3، Q3=2، Q4=1 لأول 5 أبحاث (بحد أقصى 20) + درجة الدور: الباحث الوحيد=2، الباحث المراسل=1، الباحث المشارك=0.5 (بحد أقصى 10).'
        : kind === 'encouraging'
          ? 'درجة الربع لكل بحث: Q1=5، Q2=4، Q3=3، Q4=2 (بحد أقصى 25 لأول 5 أبحاث) + درجة الدور: وحيد=2، مراسل=1، مشارك=0.5 (بحد أقصى 10).'
          : kind === 'superiorityHuman'
            ? `درجة كل بحث من جدول الأبحاث الدولية (الربع × الدور × التخصص، والقيم الناتجة شاملة درجة الدور): ${internationalTableTextFor(kind)}، ودرجة دور الباحث: وحيد=2، مراسل=1، مشارك=0.5، لأبحاث آخر 5 سنوات بحد أقصى 5 أبحاث وبحد قسم 35 درجة.`
            : kind === 'appreciationHuman'
              ? `درجة كل بحث من جدول الأبحاث الدولية (الربع × الدور × التخصص): ${internationalTableTextFor(kind)}، وتُحتسب درجة البحث = درجة الجدول − درجة الدور ودرجة الدور منفصلة: وحيد=2، مراسل=1، مشارك=0.5، فيكون مجموع البحث مساويًا لدرجة الجدول. لأبحاث آخر 5 سنوات، بحد أقصى 7 أبحاث إجمالًا (مجلس + دولي) وبحد قسم 35 درجة.`
              : `درجة كل بحث من جدول الأبحاث الدولية (الربع × الدور × التخصص): ${internationalTableTextFor(kind)}، بالإضافة لدرجة دور الباحث (وحيد=درجتان، مراسل=درجة، مشارك=0.5)، لأبحاث آخر 5 سنوات وبحد القسم الموضح في الشارة.`,
    upload: UPLOAD_TEXT['research'],
  };

  return {
    councilResearch: kind.endsWith('Human') ? council : undefined,
    internationalResearch: kind === 'appreciation' ? undefined : international,
  };
};

/** إرشادات الجائزة كاملة لاستخدامها في الاستمارة. */
export const awardFieldHints = (kind: AwardKindKey): AwardFieldHints => {
  const scoring = AWARD_SCORING[kind];
  const categoryKeys = new Set<string>(Object.keys(DETAIL_TEXT[kind] ?? {}));
  Object.keys(CATEGORY_ALIASES[kind] ?? {}).forEach((key) => categoryKeys.add(key));
  const byCategory: Record<string, ScoreHint> = {};
  categoryKeys.forEach((key) => {
    byCategory[key] = categoryScoreHint(kind, key);
  });

  const hasPublishing = scoring?.sections.some((section) => section.key === 'internationalPublication');
  const publishedScoringKey =
    kind === 'superiorityHuman' || kind === 'appreciationHuman'
      ? 'combinedGroupScore'
      : kind === 'encouraging' || kind === 'encouragingHuman'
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
