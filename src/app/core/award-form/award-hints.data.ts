/**
 * مولَّد آليًا من config/awardHints في الخادم (node scripts/sync-award-hints.js).
 * لا تُحرّره يدويًا: أي تعديل هنا يُفقد عند التوليد التالي.
 * المصدر الرسمي: الاستمارات الست في config/awardHints/*.json.
 */

export interface AwardHintField {
  key: string;
  label: string;
  max: number;
}

export interface AwardHintItem {
  key: string;
  label: string;
  max: number;
  hint: string;
  per: 'entry' | 'item' | 'research' | 'council' | 'international';
  path: string;
  section: string;
  fields: readonly AwardHintField[];
  tables?: readonly string[];
  fieldMax?: number;
}

export interface AwardHintSection {
  key: string;
  label: string;
  max: number;
  path: string | null;
  note: string | null;
  items: readonly AwardHintItem[];
}

export interface AwardHints {
  id: string;
  key: string;
  sector: string;
  prizeTitle: string;
  sectorTitle: string;
  paperTitle: string;
  total: number;
  sections: readonly AwardHintSection[];
}

export const AWARD_HINTS: Readonly<Record<string, AwardHints>> = {
  "encouraging-general": {
    "id": "encouraging-general",
    "key": "encouraging",
    "sector": "general",
    "prizeTitle": "جائزة الجامعة التشجيعية",
    "sectorTitle": "العلوم (علوم اساسية وهندسية - علوم زراعية وبيطرية - علوم طبية)",
    "paperTitle": "استمارة تقييم لنيل جائزة الجامعة التشجيعية / في العلوم لعام (2025) في مجال ................",
    "total": 100,
    "sections": [
      {
        "key": "scipScore",
        "label": "أ- النشر العلمي الدولي",
        "max": 35,
        "path": "scipScore",
        "note": "موقع Scopus",
        "items": [
          {
            "key": "hindexScore",
            "label": "عدد H-index",
            "max": 20,
            "hint": "بواقع (درجة ونصف لكل H-index واحد وبحد أقصى 20 درجة)",
            "per": "item",
            "path": "scipScore.hindexScore",
            "section": "scipScore",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 20
              }
            ]
          },
          {
            "key": "citationsScore",
            "label": "مجمل عدد الاستشهادات Citations",
            "max": 15,
            "hint": "بواقع درجة لكل 25 استشهاد Citations وبحد أقصى 15 درجة",
            "per": "item",
            "path": "scipScore.citationsScore",
            "section": "scipScore",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 15
              }
            ]
          }
        ]
      },
      {
        "key": "internationalResearchEvaluationScore",
        "label": "ب- التقييم العلمي للبحوث الدولية (آخر 5 سنوات)",
        "max": 35,
        "path": "internationalResearchEvaluationScore",
        "note": "رقم البحث (Q1=5; Q2=4; Q3=3; Q4=2)",
        "items": [
          {
            "key": "quartileScore",
            "label": "تصنيف المجلة حسب سنة النشر وفق ال Quartile في Web of Science (WOS) لمتوسط التخصصات",
            "max": 25,
            "hint": "رقم البحث (Q1=5; Q2=4; Q3=3; Q4=2) — الحد الأقصى: 5 أبحاث",
            "per": "research",
            "path": "internationalResearchEvaluationScore.quartileScore",
            "section": "internationalResearchEvaluationScore",
            "fields": [
              {
                "key": "researchScore",
                "label": "درجة البحث (الربع)",
                "max": 5
              }
            ],
            "tables": [
              "مصفوفة الربع × دور الباحث (من الاستمارة):",
              "Q1: درجة البحث 5 + الدور (وحيد 2، مراسل 1، مشارك 0.5)",
              "Q2: درجة البحث 4 + الدور (وحيد 2، مراسل 1، مشارك 0.5)",
              "Q3: درجة البحث 3 + الدور (وحيد 2، مراسل 1، مشارك 0.5)",
              "Q4: درجة البحث 2 + الدور (وحيد 2، مراسل 1، مشارك 0.5)"
            ],
            "fieldMax": 5
          },
          {
            "key": "researchRoleScore",
            "label": "درجة دور الباحث",
            "max": 10,
            "hint": "باحث وحيد (Single) درجتان، باحث مُراسل درجة، باحث مُشارك نصف درجة — إجمالي درجة البحث الواحد (درجة الربع + درجة دور الباحث)",
            "per": "research",
            "path": "internationalResearchEvaluationScore.researchRoleScore",
            "section": "internationalResearchEvaluationScore",
            "fields": [
              {
                "key": "researcherRoleScore",
                "label": "درجة دور الباحث",
                "max": 2
              }
            ],
            "tables": [
              "دور الباحث (من الاستمارة): باحث وحيد 2 — باحث مراسل 1 — باحث مشارك 0.5"
            ],
            "fieldMax": 2
          }
        ]
      },
      {
        "key": "scientificActivity",
        "label": "ج- النشاط العلمي والمجتمعي (آخر 5 سنوات)",
        "max": 30,
        "path": "scientificActivity",
        "note": null,
        "items": [
          {
            "key": "awardsGrantsPatents",
            "label": "الجوائز والمنح وبراءات الاختراع",
            "max": 5,
            "hint": "بواقع (درجتان) للجوائز وبراءات الاختراع والمنح العالمية ودرجة للجوائز والمنح الإقليمية ونصف درجة للجوائز المحلية (لا تحتسب جوائز الجامعة للنشر العلمي) ملاحظة: تُقبل براءات الاختراع حتى لو لم يُذكر اسم الجهة التي تم إجراء البراءة بها.",
            "per": "entry",
            "path": "scientificActivity.awardsGrantsPatents",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 5
              }
            ]
          },
          {
            "key": "scientificBodyMembership",
            "label": "الانضمام لهيئات النشر الدولية أو عضوية الجمعيات العلمية الدولية المتخصصة",
            "max": 5,
            "hint": "درجة في حالة الانضمام لهيئة تحرير مجلة دولية مدرجة في قاعدة بيانات Scopus أو WOS، نصف درجة في حالة الانضمام لهيئة تحرير مجلة محلية - نصف درجة في حالة عضوية الجمعيات العلمية المتخصصة",
            "per": "entry",
            "path": "scientificActivity.scientificBodyMembership",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 5
              }
            ]
          },
          {
            "key": "conferenceParticipation",
            "label": "المشاركة في المؤتمرات الدولية أو ورش العمل (خلال آخر خمس سنوات قبل التقدم للجائزة)",
            "max": 5,
            "hint": "حضور مؤتمر دولي \"إلقاء\" (درجة) - حضور مؤتمر محلي \"إلقاء\" (نصف درجة) - مشاركة في تنظيم مؤتمر أو ورشة عمل علمية أو رئاسة جلسات علمية بمؤتمر (نصف درجة)",
            "per": "entry",
            "path": "scientificActivity.conferenceParticipation",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 5
              }
            ]
          },
          {
            "key": "academicActivities",
            "label": "الإشراف على الرسائل العلمية / مؤلفات كتب تم نشرها في دور نشر دولية / التحكيم في المجلات العلمية",
            "max": 5,
            "hint": "درجة لكل عدد 2 رسالة علمية ماجستير أو دكتوراه / درجتان لكل كتاب منشور دولي ودرجة لكل كتاب منشور محلي ونصف درجة لكل فصل في كتاب أو نشر بحث مرجعي Review / نصف درجة لكل مجلة في حالة التحكيم للمجلات الدولية المدرجة في Scopus أو WOS",
            "per": "entry",
            "path": "scientificActivity.academicActivities",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 5
              }
            ]
          },
          {
            "key": "fundedResearch",
            "label": "المشروعات البحثية الممولة - إنشاء مراكز ومعامل بحثية بالجامعة",
            "max": 5,
            "hint": "درجة ونصف في حالة كون المتقدم باحث رئيسي لمشروع ممول من الأكاديمية أو تمويل دولي / درجة إذا كان باحث مشارك لمشروع ممول من الأكاديمية أو دولي / درجة لكل معمل أو مركز بحثي متخصص",
            "per": "entry",
            "path": "scientificActivity.fundedResearch",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 5
              }
            ]
          },
          {
            "key": "communityActivities",
            "label": "المشاركة في إعداد وتنفيذ البرامج الدراسية - المشاريع القومية - برامج ذات مردود مجتمعي - قوافل - استشارات وخدمات مجتمعية - الاشتراك في جمعيات خيرية ومنظمات المجتمع المدني - مشاركة في أعمال إنشائية - المشاركة في أعمال الجودة - الأنشطة الجامعية - مناصب إدارية",
            "max": 5,
            "hint": "درجة لكل نشاط مختلف",
            "per": "entry",
            "path": "scientificActivity.communityActivities",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 5
              }
            ]
          }
        ]
      }
    ]
  },
  "encouraging-human": {
    "id": "encouraging-human",
    "key": "encouraging",
    "sector": "human",
    "prizeTitle": "جائزة الجامعة التشجيعية",
    "sectorTitle": "العلوم الإنسانية والتربوية والتجارية",
    "paperTitle": "استمارة تقييم لنيل جائزة الجامعة التشجيعية في عام ( ) / في العلوم الإنسانية والتربوية والتجارية",
    "total": 100,
    "sections": [
      {
        "key": "publishing",
        "label": "أ- النشر العلمي الدولي",
        "max": 60,
        "path": null,
        "note": null,
        "items": [
          {
            "key": "councilApprovedResearchScore",
            "label": "أبحاث منشورة في مجلات مقيمة من المجلس الأعلى للجامعات (آخر 5 سنوات)",
            "max": 25,
            "hint": "ملحوظة: يُحتسب بحد أقصى 5 أبحاث.",
            "per": "council",
            "path": "councilApprovedResearchScore",
            "section": "publishing",
            "fields": [
              {
                "key": "researchScore",
                "label": "درجة البحث",
                "max": 5
              },
              {
                "key": "researcherRoleScore",
                "label": "درجة دور الباحث",
                "max": 2
              }
            ],
            "tables": [
              "جدول أبحاث المجلس الأعلى (جدول الكود، غير مطبوع في الاستمارة):",
              "تقييم 7: متخصصة 5 — غير متخصصة 4",
              "تقييم 5-6: متخصصة 4 — غير متخصصة 3",
              "تقييم 3-4: متخصصة 3 — غير متخصصة 2",
              "تقييم 1-2: متخصصة 2 — غير متخصصة 1"
            ],
            "fieldMax": 5
          },
          {
            "key": "internationalResearchScore",
            "label": "أبحاث منشورة في مجلات دولية (آخر 5 سنوات)",
            "max": 35,
            "hint": "ملحوظة: يُحتسب بحد أقصى 5 أبحاث. درجات دور الباحث: باحث وحيد = 2، باحث مُراسل = 1، باحث مُشارك = 0.5",
            "per": "international",
            "path": "internationalResearchScore",
            "section": "publishing",
            "fields": [
              {
                "key": "researchScore",
                "label": "درجة البحث",
                "max": 7
              },
              {
                "key": "researcherRoleScore",
                "label": "درجة دور الباحث",
                "max": 2
              }
            ],
            "tables": [
              "دور الباحث (من الاستمارة): باحث وحيد 2 — باحث مراسل 1 — باحث مشارك 0.5"
            ],
            "fieldMax": 7
          }
        ]
      },
      {
        "key": "scientificActivity",
        "label": "ج- النشاط العلمي والمجتمعي (آخر 5 سنوات)",
        "max": 40,
        "path": null,
        "note": null,
        "items": [
          {
            "key": "awardsGrantsPatents",
            "label": "الجوائز والمنح وبراءات الاختراع",
            "max": 5,
            "hint": "درجتان للجوائز والمنح العالمية وبراءات الاختراع. درجة للجوائز والمنح الإقليمية. نصف درجة للجوائز المحلية (لا تحتسب جوائز الجامعة للنشر العلمي).",
            "per": "entry",
            "path": "scientificActivity.awardsGrantsPatents",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 5
              }
            ]
          },
          {
            "key": "scientificBodyMembership",
            "label": "الانضمام لهيئات النشر الدولية وعضوية الجمعيات العلمية الدولية المتخصصة",
            "max": 5,
            "hint": "درجة في حالة الانضمام لهيئة تحرير مجلة دولية مدرجة في قاعدة بيانات Scopus/WOS. نصف درجة في حالة الانضمام إلى جمعية علمية متخصصة.",
            "per": "entry",
            "path": "scientificActivity.scientificBodyMembership",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 5
              }
            ]
          },
          {
            "key": "conferenceParticipation",
            "label": "المشاركة في المؤتمرات الدولية أو ورش العمل (خلال آخر خمس سنوات قبل التقدم للجائزة)",
            "max": 10,
            "hint": "حضور مؤتمر دولي مع إلقاء بحث: درجة. حضور مؤتمر محلي مع إلقاء بحث: نصف درجة. المشاركة في تنظيم مؤتمر أو ورشة عمل علمية أو رئاسة جلسات: نصف درجة. نصف درجة للمشاركة في المعارض الفنية.",
            "per": "entry",
            "path": "scientificActivity.conferenceParticipation",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 10
              }
            ]
          },
          {
            "key": "publishedWorks_reviewActivities_thesisSupervision",
            "label": "الإشراف على الرسائل العلمية / مؤلفات كتب علمية تم نشرها في دور نشر / التحكيم في المجلات العلمية",
            "max": 10,
            "hint": "درجة لكل رسالة علمية (ماجستير أو دكتوراه). كتاب منشور في دور نشر دولية: درجتان. كتاب منشور محلي: درجة. نشر فصل في كتاب: درجة. التحكيم: درجة لكل مجلة دولية مفهرسة في Scopus/WOS، ونصف درجة للمجلات المحلية المتخصصة، ونصف درجة لتحكيم رسالة علمية أو كتاب منشور. درجة للتحكيم للجان الترقيات. 3 درجات لتحقيق وترجمة كتب.",
            "per": "entry",
            "path": "scientificActivity.publishedWorks_reviewActivities_thesisSupervision",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 10
              }
            ]
          },
          {
            "key": "fundedResearch",
            "label": "المشروعات البحثية الممولة - إنشاء مراكز ومعامل بحثية بالجامعة",
            "max": 5,
            "hint": "المشروعات: درجتان باحث رئيسي لمشروع ممول من الأكاديمية أو تمويل دولي. درجة باحث مشارك لمشروع ممول من الأكاديمية أو تمويل دولي. نصف درجة للمشاركة في مشاريع ممولة من الجامعة. درجة لكل معمل أو مركز بحثي متخصص.",
            "per": "entry",
            "path": "scientificActivity.fundedResearch",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 5
              }
            ]
          },
          {
            "key": "communityActivities",
            "label": "المشاركة في إعداد وتنفيذ البرامج الدراسية - المشاريع القومية - برامج ذات مردود مجتمعي - قوافل - عضوية لجان علمية بالجامعة أو خارجها - استشارات وخدمات مجتمعية - الاشتراك في جمعيات خيرية ومنظمات المجتمع المدني - مشاركة في أعمال إنشائية - المشاركة في أعمال الجودة - الأنشطة الجامعية - مناصب إدارية أو مناصب مرموقة",
            "max": 5,
            "hint": "درجتان: إعداد وتنفيذ البرامج الدراسية. ثلاث درجات: للمشاركة في المشاريع القومية. درجتان: استشارات وخدمات مجتمعية وثقافية. درجتان: برامج ذات مردود مجتمعي. درجتان: الاشتراك في جمعيات خيرية أو منظمات المجتمع المدني. درجتان: المشاركة في الأعمال الإنشائية. ثلاث درجات: مدير وحدة الجودة بالكلية. درجتان: رئيس معيار. درجة: عضو بأحد المعايير. درجتان: أنشطة طلابية ومجتمعية. 5 درجات: رئيس جامعة / نائب رئيس جامعة / مناصب مرموقة. 4 درجات: عميد كلية / وكيل كلية. 3 درجات: رئيس قسم / مدير برنامج أكاديمي.",
            "per": "entry",
            "path": "scientificActivity.communityActivities",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 5
              }
            ]
          }
        ]
      }
    ]
  },
  "superiority-general": {
    "id": "superiority-general",
    "key": "superiority",
    "sector": "general",
    "prizeTitle": "جائزة الجامعة للتفوق",
    "sectorTitle": "العلوم (علوم اساسية وهندسية - علوم زراعية وبيطرية - علوم طبية)",
    "paperTitle": "استمارة تقييم لنيل جائزة الجامعة للتفوق / في العلوم لعام .................. في مجال العلوم ..................................",
    "total": 100,
    "sections": [
      {
        "key": "scipScore",
        "label": "أ- النشر العلمي الدولي",
        "max": 35,
        "path": "scipScore",
        "note": "موقع Scopus",
        "items": [
          {
            "key": "hindexScore",
            "label": "عدد H-index",
            "max": 20,
            "hint": "بواقع درجة لكل H-index واحد بحد أقصى 20 درجة",
            "per": "item",
            "path": "scipScore.hindexScore",
            "section": "scipScore",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 20
              }
            ]
          },
          {
            "key": "citationsScore",
            "label": "مجمل عدد الاستشهادات Citations",
            "max": 15,
            "hint": "بواقع درجة لكل 50 استشهاد Citations بحد أقصى 15 درجة",
            "per": "item",
            "path": "scipScore.citationsScore",
            "section": "scipScore",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 15
              }
            ]
          }
        ]
      },
      {
        "key": "internationalResearchEvaluationScore",
        "label": "ب- التقييم العلمي للبحوث الدولية",
        "max": 30,
        "path": "internationalResearchEvaluationScore",
        "note": "رقم البحث (Q1=4; Q2=3; Q3=2; Q4=1) بحد أقصى 5 أبحاث",
        "items": [
          {
            "key": "quartileScore",
            "label": "تصنيف المجلة حسب سنة النشر وفق ال Quartile في Web of Science (WOS) لمتوسط التخصصات",
            "max": 20,
            "hint": "رقم البحث (Q1=4; Q2=3; Q3=2; Q4=1) بحد أقصى 5 أبحاث",
            "per": "research",
            "path": "internationalResearchEvaluationScore.quartileScore",
            "section": "internationalResearchEvaluationScore",
            "fields": [
              {
                "key": "researchScore",
                "label": "درجة البحث (الربع)",
                "max": 4
              }
            ],
            "tables": [
              "مصفوفة الربع × دور الباحث (من الاستمارة):",
              "Q1: درجة البحث 4 + الدور (وحيد 2، مراسل 1، مشارك 0.5)",
              "Q2: درجة البحث 3 + الدور (وحيد 2، مراسل 1، مشارك 0.5)",
              "Q3: درجة البحث 2 + الدور (وحيد 2، مراسل 1، مشارك 0.5)",
              "Q4: درجة البحث 1 + الدور (وحيد 2، مراسل 1، مشارك 0.5)"
            ],
            "fieldMax": 4
          },
          {
            "key": "researchRoleScore",
            "label": "دور الباحث: باحث وحيد = 2 / باحث مُراسل = 1 / باحث مُشارك = 0.5",
            "max": 10,
            "hint": "باحث وحيد = 2، باحث مُراسل = 1، باحث مُشارك = 0.5",
            "per": "research",
            "path": "internationalResearchEvaluationScore.researchRoleScore",
            "section": "internationalResearchEvaluationScore",
            "fields": [
              {
                "key": "researcherRoleScore",
                "label": "درجة دور الباحث",
                "max": 2
              }
            ],
            "tables": [
              "دور الباحث (من الاستمارة): باحث وحيد 2 — باحث مراسل 1 — باحث مشارك 0.5"
            ],
            "fieldMax": 2
          }
        ]
      },
      {
        "key": "scientificActivity",
        "label": "ج- النشاط العلمي",
        "max": 35,
        "path": "scientificActivity",
        "note": null,
        "items": [
          {
            "key": "awardsGrantsPatents",
            "label": "الجوائز والمنح وبراءات الاختراع",
            "max": 6,
            "hint": "بواقع درجتان للجوائز وبراءات الاختراع والمنح العالمية ودرجة للجوائز والمنح الإقليمية ونصف درجة للجوائز المحلية (لا تحتسب جوائز الجامعة للنشر العلمي) ملاحظة: تُقبل براءات الاختراع حتى لو لم يُذكر اسم الجهة التي تم إجراء البراءة بها.",
            "per": "entry",
            "path": "scientificActivity.awardsGrantsPatents",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 6
              }
            ]
          },
          {
            "key": "scientificBodyMembership",
            "label": "الانضمام لهيئات النشر الدولية أو عضوية الجمعيات العلمية الدولية المتخصصة",
            "max": 4,
            "hint": "بواقع درجة في حالة الانضمام لهيئة تحرير مجلة دولية مدرجة في قاعدة بيانات Scopus أو WOS ، درجة في حالة عضوية الجمعيات العلمية المتخصصة، نصف درجة في حالة الانضمام لهيئة تحرير مجلة محلية",
            "per": "entry",
            "path": "scientificActivity.scientificBodyMembership",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 4
              }
            ]
          },
          {
            "key": "conferenceParticipation",
            "label": "المشاركة في المؤتمرات الدولية أو ورش العمل",
            "max": 4,
            "hint": "حضور مؤتمر دولي \"إلقاء\" (درجة) - حضور مؤتمر محلي \"إلقاء\" (نصف درجة) - مشاركة في تنظيم مؤتمر أو ورشة عمل علمية أو رئاسة جلسات (نصف درجة).",
            "per": "entry",
            "path": "scientificActivity.conferenceParticipation",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 4
              }
            ]
          },
          {
            "key": "thesisSupervision",
            "label": "الإشراف على الرسائل العلمية",
            "max": 4,
            "hint": "بواقع درجة لكل عدد 3 رسالة علمية ماجستير أو دكتوراه",
            "per": "entry",
            "path": "scientificActivity.thesisSupervision",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 4
              }
            ]
          },
          {
            "key": "publishedWorks",
            "label": "مؤلفات علمية تم نشرها في دور نشر دولية",
            "max": 3,
            "hint": "كتاب منشور دولي (درجتان)، كتاب منشور محلي (درجة)، نشر فصل في كتاب (نصف درجة)، نشر بحث مرجعي Review (نصف درجة).",
            "per": "entry",
            "path": "scientificActivity.publishedWorks",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 3
              }
            ]
          },
          {
            "key": "reviewActivities",
            "label": "التحكيم للمجلات العلمية المتخصصة والتحكيم الخارجي للرسائل العلمية وتحكيم الكتب المنشورة بدور نشر دولية",
            "max": 3,
            "hint": "نصف درجة لكل مجلة في حالة التحكيم للمجلات الدولية المدرجة في Scopus أو WOS / نصف درجة في حالة تحكيم رسالة علمية أو تحكيم كتاب منشور دولياً",
            "per": "entry",
            "path": "scientificActivity.reviewActivities",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 3
              }
            ]
          },
          {
            "key": "fundedResearch",
            "label": "الحصول على المشروعات البحثية الممولة أو إنشاء مراكز ومعامل بحثية بالجامعة",
            "max": 6,
            "hint": "درجة في حالة كون المتقدم باحث رئيسي لمشروع ممول من الأكاديمية أو تمويل دولي / نصف درجة إذا كان باحث مشارك لمشروع ممول من الأكاديمية أو دولي / درجتان لكل معمل أو مركز بحثي متخصص",
            "per": "entry",
            "path": "scientificActivity.fundedResearch",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 6
              }
            ]
          },
          {
            "key": "communityActivities",
            "label": "المشاركة في إعداد وتنفيذ البرامج الدراسية - المشاريع القومية - برامج ذات مردود مجتمعي - قوافل - عضوية لجان علمية بالجامعة أو خارجها - استشارات وخدمات مجتمعية - الاشتراك في جمعيات خيرية ومنظمات المجتمع المدني - مشاركة في أعمال إنشائية - المشاركة في أعمال الجودة - الأنشطة الجامعية - مناصب إدارية",
            "max": 5,
            "hint": "درجة لكل نشاط مختلف",
            "per": "entry",
            "path": "scientificActivity.communityActivities",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 5
              }
            ]
          }
        ]
      }
    ]
  },
  "superiority-human": {
    "id": "superiority-human",
    "key": "superiority",
    "sector": "human",
    "prizeTitle": "جائزة الجامعة للتفوق",
    "sectorTitle": "العلوم الإنسانية والتربوية والتجارية",
    "paperTitle": "استمارة تقييم لنيل جائزة التفوق لعام ( ) / في العلوم الإنسانية والتربوية والتجارية",
    "total": 100,
    "sections": [
      {
        "key": "publishing",
        "label": "أ- النشر العلمي",
        "max": 55,
        "path": null,
        "note": null,
        "items": [
          {
            "key": "councilApprovedResearchScore",
            "label": "أبحاث منشورة في مجلات مقيمة من المجلس الأعلى للجامعات (آخر 5 سنوات)",
            "max": 20,
            "hint": "ملحوظة: يُحتسب بحد أقصى 4 أبحاث.",
            "per": "council",
            "path": "councilApprovedResearchScore",
            "section": "publishing",
            "fields": [
              {
                "key": "researchScore",
                "label": "درجة البحث",
                "max": 5
              },
              {
                "key": "researcherRoleScore",
                "label": "درجة دور الباحث",
                "max": 2
              }
            ],
            "tables": [
              "جدول أبحاث المجلس الأعلى (جدول الكود، غير مطبوع في الاستمارة):",
              "تقييم 7: متخصصة 5 — غير متخصصة 4",
              "تقييم 5-6: متخصصة 4 — غير متخصصة 3",
              "تقييم 3-4: متخصصة 3 — غير متخصصة 2",
              "تقييم 1-2: متخصصة 2 — غير متخصصة 1"
            ],
            "fieldMax": 5
          },
          {
            "key": "internationalResearchScore",
            "label": "أبحاث منشورة في مجلات دولية (آخر 5 سنوات)",
            "max": 35,
            "hint": "ملحوظة: يُحتسب بحد أقصى 5 أبحاث، وتكون درجات دور الباحث كالآتي: باحث وحيد = 2، باحث مُراسل = 1، باحث مُشارك = 0.5",
            "per": "international",
            "path": "internationalResearchScore",
            "section": "publishing",
            "fields": [
              {
                "key": "researchScore",
                "label": "درجة البحث",
                "max": 7
              },
              {
                "key": "researcherRoleScore",
                "label": "درجة دور الباحث",
                "max": 2
              }
            ],
            "tables": [
              "دور الباحث (من الاستمارة): باحث وحيد 2 — باحث مراسل 1 — باحث مشارك 0.5"
            ],
            "fieldMax": 7
          }
        ]
      },
      {
        "key": "scientificActivity",
        "label": "ب- الأنشطة العلمية والأنشطة الإدارية والمجتمعية",
        "max": 45,
        "path": null,
        "note": null,
        "items": [
          {
            "key": "awardsGrantsPatents",
            "label": "الجوائز والمنح وبراءات الاختراع",
            "max": 7,
            "hint": "درجتان للجوائز والمنح العالمية وبراءات الاختراع. درجة للجوائز والمنح الإقليمية. نصف درجة للجوائز المحلية (لا تحتسب جوائز الجامعة للنشر العلمي).",
            "per": "entry",
            "path": "scientificActivity.awardsGrantsPatents",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 7
              }
            ]
          },
          {
            "key": "scientificBodyMembership",
            "label": "الانضمام لهيئات النشر الدولية أو عضوية الجمعيات العلمية الدولية المتخصصة",
            "max": 7,
            "hint": "درجة في حالة الانضمام لهيئة تحرير مجلة دولية مدرجة في قاعدة بيانات Scopus/WOS. نصف درجة في حالة الانضمام إلى جمعية علمية متخصصة.",
            "per": "entry",
            "path": "scientificActivity.scientificBodyMembership",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 7
              }
            ]
          },
          {
            "key": "conferenceParticipation",
            "label": "المشاركة في المؤتمرات الدولية أو ورش العمل والمشاركة في المعارض الفنية",
            "max": 7,
            "hint": "حضور مؤتمر دولي مع إلقاء بحث: درجة. حضور مؤتمر محلي مع إلقاء بحث: نصف درجة. المشاركة في تنظيم مؤتمر أو ورشة عمل علمية أو رئاسة جلسات: نصف درجة. نصف درجة للمشاركة في المعارض الفنية.",
            "per": "entry",
            "path": "scientificActivity.conferenceParticipation",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 7
              }
            ]
          },
          {
            "key": "thesisSupervision",
            "label": "الإشراف على الرسائل العلمية",
            "max": 7,
            "hint": "درجة لكل رسالة علمية (ماجستير أو دكتوراه).",
            "per": "entry",
            "path": "scientificActivity.thesisSupervision",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 7
              }
            ]
          },
          {
            "key": "combinedGroupScore",
            "label": "مؤلفات علمية منشورة في دور نشر دولية - التحكيم الخارجي للرسائل والكتب - المشاركة في المشروعات البحثية الممولة",
            "max": 7,
            "hint": "كتاب منشور في دور نشر دولية: درجتان. كتاب منشور محلي: درجة. نشر فصل في كتاب: درجة. التحكيم: درجة لكل مجلة دولية مفهرسة في Scopus/WOS، ونصف درجة للمجلات المحلية المتخصصة، ونصف درجة لتحكيم رسالة علمية أو كتاب منشور. درجة للتحكيم للجان الترقيات. 3 درجات لتحقيق وترجمة كتب. المشروعات: درجتان باحث رئيسي لمشروع ممول من الأكاديمية أو تمويل دولي. درجة باحث مشارك لمشروع ممول من الأكاديمية أو تمويل دولي. نصف درجة للمشاركة في مشاريع ممولة من الجامعة.",
            "per": "entry",
            "path": "scientificActivity.combinedGroupScore",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 7
              }
            ]
          },
          {
            "key": "block6",
            "label": "المشاركة في إعداد وتنفيذ البرامج الدراسية والمشروعات القومية، والقوافل والاستشارات والخدمات المجتمعية والثقافية، وأنشطة الجودة والمناصب الإدارية",
            "max": 10,
            "hint": "درجتان: إعداد وتنفيذ البرامج الدراسية. ثلاث درجات: للمشاركة في المشاريع القومية. درجتان: استشارات وخدمات مجتمعية وثقافية. درجتان: برامج ذات مردود مجتمعي. درجتان: الاشتراك في جمعيات خيرية أو منظمات المجتمع المدني. درجتان: المشاركة في الأعمال الإنشائية. ثلاث درجات: مدير وحدة الجودة بالكلية. درجتان: رئيس معيار. درجة: عضو بأحد المعايير. درجتان: أنشطة طلابية ومجتمعية. 5 درجات: رئيس جامعة / نائب رئيس جامعة / مناصب مرموقة. 4 درجات: عميد كلية / وكيل كلية. 3 درجات: رئيس قسم / مدير برنامج أكاديمي.",
            "per": "entry",
            "path": "scientificActivity.block6",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 10
              }
            ]
          }
        ]
      }
    ]
  },
  "appreciation-general": {
    "id": "appreciation-general",
    "key": "appreciation",
    "sector": "general",
    "prizeTitle": "جائزة الجامعة التقديرية",
    "sectorTitle": "العلوم (علوم اساسية وهندسية - علوم زراعية وبيطرية - علوم طبية)",
    "paperTitle": "استمارة تقييم لنيل جائزة الجامعة التقديرية / في العلوم لعام ( ) في مجال ................",
    "total": 100,
    "sections": [
      {
        "key": "scipScore",
        "label": "أ- النشر العلمي الدولي",
        "max": 40,
        "path": "scipScore",
        "note": "موقع Scopus",
        "items": [
          {
            "key": "hindexScore",
            "label": "عدد H-index",
            "max": 25,
            "hint": "بواقع درجة لكل H-index واحد بحد أقصى 25 درجة",
            "per": "item",
            "path": "scipScore.hindexScore",
            "section": "scipScore",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 25
              }
            ]
          },
          {
            "key": "citationsScore",
            "label": "مجمل عدد الاستشهادات Citations",
            "max": 15,
            "hint": "بواقع درجة لكل 100 استشهاد Citations بحد أقصى 15 درجة",
            "per": "item",
            "path": "scipScore.citationsScore",
            "section": "scipScore",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 15
              }
            ]
          }
        ]
      },
      {
        "key": "scientificActivity",
        "label": "ب- الأنشطة العلمية",
        "max": 40,
        "path": "scientificActivity",
        "note": null,
        "items": [
          {
            "key": "awardsGrantsPatents",
            "label": "الجوائز والمنح وبراءات الاختراع",
            "max": 5,
            "hint": "بواقع درجتان للجوائز وبراءات الاختراع والمنح العالمية ودرجة للجوائز والمنح الاقليمية ونصف درجة للجوائز المحلية (لا تحتسب جوائز الجامعة للنشر العلمي) ملاحظة: تُقبل براءات الاختراع حتى لو لم يُذكر اسم الجهة التي تم إجراء البراءة بها.",
            "per": "entry",
            "path": "scientificActivity.awardsGrantsPatents",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 5
              }
            ]
          },
          {
            "key": "scientificBodyMembership",
            "label": "الانضمام لهيئات النشر الدولية او عضوية الجمعيات العلمية الدولية المتخصصة",
            "max": 5,
            "hint": "بواقع درجة في حالة الانضمام لهيئة تحرير مجلة دولية مدرجة في قاعدة بيانات Scopus اوWOS ، درجة في حالة عضوية الجمعيات العلمية المتخصصة، نصف درجة في حالة الانضمام لهيئة تحرير مجلة محلية",
            "per": "entry",
            "path": "scientificActivity.scientificBodyMembership",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 5
              }
            ]
          },
          {
            "key": "conferenceParticipation",
            "label": "المشاركة في المؤتمرات الدولية او ورش العمل",
            "max": 5,
            "hint": "حضور مؤتمر دولي (درجة) - حضور مؤتمر محلي (نصف درجة) / مشاركة في تنظيم مؤتمر او ورشة عمل علمية او رئاسة جلسات (نصف درجة).",
            "per": "entry",
            "path": "scientificActivity.conferenceParticipation",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 5
              }
            ]
          },
          {
            "key": "thesisSupervision",
            "label": "الاشراف على الرسائل العلمية",
            "max": 5,
            "hint": "بواقع (درجة) لكل عدد 3 رسالة علمية ماجستير او دكتوراه",
            "per": "entry",
            "path": "scientificActivity.thesisSupervision",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 5
              }
            ]
          },
          {
            "key": "publishedWorks",
            "label": "مؤلفات علمية تم نشرها في دور نشر دولية",
            "max": 5,
            "hint": "كتاب منشور دولي (درجتان)، كتاب منشور محلي (درجة)، نشر فصل في كتاب (نصف درجة)، نشر بحث مرجعي Review (نصف درجة).",
            "per": "entry",
            "path": "scientificActivity.publishedWorks",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 5
              }
            ]
          },
          {
            "key": "reviewActivities",
            "label": "التحكيم للمجلات العلمية المتخصصة والتحكيم الخارجي للرسائل العلمية وتحكيم الكتب المنشورة بدور نشر دولية و التحكيم للجان العلمية (الترقيات)",
            "max": 5,
            "hint": "نصف درجة لكل مجلة في حالة التحكيم للمجلات الدولية المدرجة في Scopus اوWOS / نصف درجة في حالة تحكيم رسالة علمية أو تحكيم كتاب منشور دوليا أو لجان ترقيات",
            "per": "entry",
            "path": "scientificActivity.reviewActivities",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 5
              }
            ]
          },
          {
            "key": "fundedResearch",
            "label": "الحصول علي المشروعات البحثية الممولة أو انشاء مراكز ومعامل بحثية بالجامعة",
            "max": 10,
            "hint": "درجة و نصف في حالة كون المتقدم باحث رئيسي لمشروع ممول من الاكاديمية او تمويل دولي / درجة اذا كان باحث مشارك لمشروع ممول من الاكاديمية أو دولي / نصف درجة للمشاريع الممولة من الجامعة / درجتان لكل معمل او مركز بحثي متخصص",
            "per": "entry",
            "path": "scientificActivity.fundedResearch",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 10
              }
            ]
          }
        ]
      },
      {
        "key": "communityActivity",
        "label": "ج- الأنشطة الادارية والمجتمعية",
        "max": 20,
        "path": "communityActivity",
        "note": null,
        "items": [
          {
            "key": "communityActivitySub",
            "label": "المشاركة في اعداد وتنفيذ البرامج الدراسية - المشاريع القومية - برامج ذات مردود مجتمعي - قوافل - عضوية لجان علمية بالجامعة او خارجها - استشارات وخدمات المجتمع المدني - الاشتراك في جمعيات خيرية ومنظمات المجتمع المدني - مشاركة في اعمال انشائية - المشاركة في اعمال الجودة - الانشطة الجامعية - عضوية لجان ترقيات",
            "max": 15,
            "hint": "درجة واحدة عن كل نشاط من الانشطة",
            "per": "entry",
            "path": "communityActivity.communityActivitySub",
            "section": "communityActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 15
              }
            ]
          },
          {
            "key": "administrativePositions",
            "label": "مناصب إدارية",
            "max": 5,
            "hint": "5 درجات (رئيس جامعة - نائب رئيس جامعة - مناصب مرموقة خارج الجامعة)، 4 درجات (عميد كلية - وكيل كلية)، 3 درجات (رئيس قسم - مدير برنامج اكاديمي)",
            "per": "entry",
            "path": "communityActivity.administrativePositions",
            "section": "communityActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 5
              }
            ]
          }
        ]
      }
    ]
  },
  "appreciation-human": {
    "id": "appreciation-human",
    "key": "appreciation",
    "sector": "human",
    "prizeTitle": "جائزة الجامعة التقديرية",
    "sectorTitle": "العلوم الإنسانية والتربوية والتجارية",
    "paperTitle": "استمارة تقييم لنيل جائزة الجامعة التقديرية لعام ( ) / في العلوم الإنسانية والتربوية والتجارية",
    "total": 100,
    "sections": [
      {
        "key": "publishing",
        "label": "أ- النشر العلمي الدولي",
        "max": 35,
        "path": null,
        "note": null,
        "items": [
          {
            "key": "councilApprovedResearchScore",
            "label": "أبحاث منشورة في مجلات متخصصة مقيمة من المجلس الأعلى للجامعات - أبحاث منشورة في مجلة إقليمية أو دولية متخصصة - أبحاث منشورة في مجلات دولية متخصصة مفهرسة Scopus - أبحاث منشورة في مجلات دولية متخصصة ومفهرسة في WOS",
            "max": 35,
            "hint": "أبحاث منشورة في مجلات مقيمة من المجلس الأعلى للجامعات (آخر 5 سنوات) وأبحاث منشورة في مجلات دولية (آخر 5 سنوات) — الحد الأقصى: 7 أبحاث (35 درجة) — دور الباحث: باحث وحيد = 2 / باحث مُراسل = 1 / باحث مُشارك = 0.5",
            "per": "research",
            "path": "councilApprovedResearchScore",
            "section": "publishing",
            "fields": [
              {
                "key": "researchScore",
                "label": "درجة البحث",
                "max": 5
              },
              {
                "key": "researcherRoleScore",
                "label": "درجة دور الباحث",
                "max": 2
              }
            ],
            "tables": [
              "جدول أبحاث المجلس الأعلى (جدول الكود، غير مطبوع في الاستمارة):",
              "تقييم 7: متخصصة 5 — غير متخصصة 4",
              "تقييم 5-6: متخصصة 4 — غير متخصصة 3",
              "تقييم 3-4: متخصصة 3 — غير متخصصة 2",
              "تقييم 1-2: متخصصة 2 — غير متخصصة 1"
            ],
            "fieldMax": 5
          }
        ]
      },
      {
        "key": "scientificActivity",
        "label": "ب- الأنشطة العلمية والمجتمعية",
        "max": 40,
        "path": null,
        "note": null,
        "items": [
          {
            "key": "awardsGrantsPatents",
            "label": "الجوائز والمنح وبراءات الاختراع",
            "max": 5,
            "hint": "درجتان للجوائز والمنح العالمية وبراءات الاختراع. درجة للجوائز والمنح الإقليمية. نصف درجة للجوائز المحلية (لا تحتسب جوائز الجامعة للنشر العلمي).",
            "per": "entry",
            "path": "scientificActivity.awardsGrantsPatents",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 5
              }
            ]
          },
          {
            "key": "scientificBodyMembership",
            "label": "الانضمام لهيئات النشر أو عضوية الجمعيات العلمية المتخصصة",
            "max": 5,
            "hint": "درجة في حالة الانضمام لهيئة تحرير مجلة دولية مدرجة في قاعدة بيانات Scopus/WOS. نصف درجة في حالة الانضمام إلى جمعية علمية متخصصة.",
            "per": "entry",
            "path": "scientificActivity.scientificBodyMembership",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 5
              }
            ]
          },
          {
            "key": "conferenceParticipation",
            "label": "المشاركة في المؤتمرات الدولية وورش العمل - المشاركة في المعارض الفنية",
            "max": 5,
            "hint": "حضور مؤتمر دولي مع إلقاء بحث: درجة. حضور مؤتمر محلي مع إلقاء بحث: نصف درجة. المشاركة في تنظيم مؤتمر أو ورشة عمل علمية أو رئاسة جلسات: نصف درجة. نصف درجة للمشاركة في المعارض الفنية.",
            "per": "entry",
            "path": "scientificActivity.conferenceParticipation",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 5
              }
            ]
          },
          {
            "key": "thesisSupervision",
            "label": "الإشراف على الرسائل العلمية",
            "max": 15,
            "hint": "درجة لكل رسالة علمية (ماجستير أو دكتوراه).",
            "per": "entry",
            "path": "scientificActivity.thesisSupervision",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 15
              }
            ]
          },
          {
            "key": "publishedWorks_reviewActivities_fundedResearch_bookTranslation",
            "label": "مؤلفات علمية تم نشرها في دور نشر - التحكيم للمجلات والتحكيم الخارجي للرسائل واللجان العلمية (الترقيات) وتحكيم الكتب المنشورة بدور نشر علمية - المشاركة في المشروعات البحثية الممولة - تحقيق وترجمة كتب",
            "max": 10,
            "hint": "كتاب منشور في دور نشر دولية: درجتان. كتاب منشور محلي: درجة. نشر فصل في كتاب: درجة. التحكيم: درجة لكل مجلة دولية مفهرسة في Scopus/WOS، ونصف درجة للمجلات المحلية المتخصصة، ونصف درجة لتحكيم رسالة علمية أو كتاب منشور. درجة للتحكيم للجان الترقيات. 3 درجات لتحقيق وترجمة كتب. المشروعات: درجتان باحث رئيسي لمشروع ممول من الأكاديمية أو تمويل دولي. درجة باحث مشارك لمشروع ممول من الأكاديمية أو تمويل دولي. نصف درجة للمشاركة في مشاريع ممولة من الجامعة. نشر بحث مرجعي (Review): نصف درجة.",
            "per": "entry",
            "path": "scientificActivity.publishedWorks_reviewActivities_fundedResearch_bookTranslation",
            "section": "scientificActivity",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 10
              }
            ]
          }
        ]
      },
      {
        "key": "communityActivities",
        "label": "ج- الأنشطة الإدارية والمجتمعية",
        "max": 25,
        "path": null,
        "note": null,
        "items": [
          {
            "key": "communityActivitiesSub",
            "label": "المشاركة في إعداد وتنفيذ البرامج الدراسية - المشاركة في المشاريع القومية - برامج ذات مردود مجتمعي - قوافل - عضوية لجان علمية بالجامعة أو خارجها - استشارات وخدمات مجتمعية - الاشتراك في جمعيات خيرية ومنظمات المجتمع المدني - مشاركة في أعمال إنشائية - المشاركة في أعمال الجودة - الأنشطة الجامعية والثقافية المختلفة",
            "max": 20,
            "hint": "درجتان: إعداد وتنفيذ البرامج الدراسية. ثلاث درجات: للمشاركة في المشاريع القومية. درجتان: استشارات وخدمات مجتمعية وثقافية. درجتان: برامج ذات مردود مجتمعي. درجتان: الاشتراك في جمعيات خيرية أو منظمات المجتمع المدني. درجتان: المشاركة في الأعمال الإنشائية. ثلاث درجات: مدير وحدة الجودة بالكلية. درجتان: رئيس معيار. درجة: عضو بأحد المعايير. درجتان: أنشطة طلابية ومجتمعية.",
            "per": "entry",
            "path": "communityActivities.communityActivitiesSub",
            "section": "communityActivities",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 20
              }
            ]
          },
          {
            "key": "administrativePositions",
            "label": "مناصب إدارية",
            "max": 5,
            "hint": "5 درجات: رئيس جامعة / نائب رئيس جامعة / مناصب مرموقة. 4 درجات: عميد كلية / وكيل كلية. 3 درجات: رئيس قسم / مدير برنامج أكاديمي.",
            "per": "entry",
            "path": "communityActivities.administrativePositions",
            "section": "communityActivities",
            "fields": [
              {
                "key": "score",
                "label": "الدرجة",
                "max": 5
              }
            ]
          }
        ]
      }
    ]
  }
} as const;
