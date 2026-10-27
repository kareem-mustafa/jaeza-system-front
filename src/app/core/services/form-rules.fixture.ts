/**
 * لقطة من قواعد الباك (GET /api/config/form-rules) — للاختبارات فقط.
 *
 * اتولّدت من: back-end-jaeza-system/config/formRules.js
 * الهدف: نختبر أن الواجهة تستخدم رسائل الباك نفسها بالضبط.
 * ملاحظة: هذا الملف ليس جزءًا من الإصدار (build) للتطبيق (tsconfig.app.json يختار main.ts فقط).
 */

/* eslint-disable */
export const FORM_RULES_FIXTURE = {
  "judgesCount": 3,
  "minJudgesCount": 1,
  "scientificPublishingJudgesCount": 1,
  "maxScientificEntries": 3,
  "maxSuperiorityEntries": 6,
  "passwordMinLength": 6,
  "passwordMaxBytes": 72,
  "patterns": {
    "universityEmail": {
      "source": "^[^\\s@]+@([a-z0-9-]+\\.)*(svu|svnu)\\.edu\\.eg$",
      "example": "name@svu.edu.eg",
      "description": "بريد جامعي ينتهي بـ svu.edu.eg أو svnu.edu.eg"
    },
    "email": {
      "source": "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$",
      "example": "name@example.com",
      "description": "بريد إلكتروني بصيغة name@domain.tld"
    },
    "phone": {
      "source": "^01[0125][0-9]{8}$",
      "example": "01012345678",
      "description": "رقم هاتف مصري من 11 رقم يبدأ بـ 010 أو 011 أو 012 أو 015"
    },
    "nid": {
      "source": "^\\d{14}$",
      "example": "29801011234567",
      "description": "رقم قومي من 14 رقم إنجليزي"
    },
    "otp": {
      "source": "^\\d{6}$",
      "example": "123456",
      "description": "رمز تحقق من 6 أرقام"
    },
    "digits": {
      "source": "^\\d+$",
      "example": "123",
      "description": "أرقام إنجليزية فقط (0-9)"
    },
    "integer": {
      "source": "^-?\\d+$",
      "example": "-5",
      "description": "رقم صحيح بدون كسور"
    },
    "httpUrl": {
      "source": "^https?://.+",
      "example": "https://example.com",
      "description": "رابط كامل يبدأ بـ http:// أو https://"
    },
    "isoDate": {
      "source": "^\\d{4}-\\d{2}-\\d{2}$",
      "example": "2026-09-30",
      "description": "تاريخ بصيغة YYYY-MM-DD"
    },
    "objectId": {
      "source": "^[0-9a-fA-F]{24}$",
      "example": "66a1b2c3d4e5f60718293a4b",
      "description": "معرّف من 24 خانة (أرقام وحروف a-f)"
    }
  },
  "file": {
    "maxFileSize": 104857600,
    "maxFileSizeMb": 100,
    "allowedMimeTypes": [
      "application/pdf",
      "image/jpeg",
      "image/png"
    ],
    "allowedExtensions": [
      ".pdf",
      ".jpg",
      ".jpeg",
      ".png"
    ],
    "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت."
  },
  "globalErrors": {
    "UNAUTHENTICATED": {
      "message": "يجب تسجيل الدخول أولاً",
      "hint": "سجّل الدخول بحسابك الجامعي ثم أعد المحاولة."
    },
    "SESSION_EXPIRED": {
      "message": "انتهت صلاحية الجلسة، سجّل الدخول مرة أخرى",
      "hint": "سجّل الدخول من جديد ثم ارجع إلى الصفحة التي كنت فيها."
    },
    "TOKEN_INVALID": {
      "message": "التوكن غير صالح",
      "hint": "امسح بيانات الجلسة من المتصفح وسجّل الدخول من جديد."
    },
    "FORBIDDEN": {
      "message": "غير مسموح لك بالوصول إلى هذا المورد",
      "hint": "إذا لم يكن لديك صلاحية، فتواصل مع رئيس اللجنة أو مدير النظام المسؤول."
    },
    "NOT_FOUND": {
      "message": "المسار غير موجود",
      "hint": "تأكد من الرابط، أو ارجع لصفحة البداية."
    },
    "RESOURCE_NOT_FOUND": {
      "message": "العنصر المطلوب غير موجود",
      "hint": "ربما تم حذفه أو تغييره — حدّث الصفحة وحاول مرة أخرى."
    },
    "INTERNAL_ERROR": {
      "message": "حدث خطأ في الخادم",
      "hint": "المشكلة من الخادم وليست من بياناتك. حاول مرة أخرى بعد قليل، وإن استمرت المشكلة فأبلغ مدير النظام."
    },
    "RATE_LIMITED": {
      "message": "عدد الطلبات كبير",
      "hint": "انتظر قليلًا قبل تقديم طلب جديد."
    },
    "FILE_TOO_LARGE": {
      "message": "حجم الملف أكبر من المسموح به (100 ميجابايت كحد أقصى)",
      "hint": "صغّر الملف أو ارفعه مضغوطًا (PDF مضغوط) ليصبح أقل من 100 ميجابايت."
    },
    "NETWORK_ERROR": {
      "message": "لا يوجد اتصال بالخادم",
      "hint": "تأكد من الاتصال بالإنترنت وحاول مرة أخرى. إن استمرت المشكلة، تواصل مع الدعم الفني."
    },
    "TIMEOUT": {
      "message": "الطلب استغرق وقتًا طويلًا",
      "hint": "الطلب كبير أو الشبكة بطيئة — قلّل حجم الطلب وحاول مرة أخرى."
    },
    "CONFLICT": {
      "message": "هذه البيانات مسجّلة بالفعل",
      "hint": "هناك تعارض مع بيانات موجودة — عدّل القيم وحاول مرة أخرى."
    },
    "DUPLICATE": {
      "message": "هذه البيانات مسجّلة من قبل",
      "hint": "استخدم بيانات أخرى أو عدّل السجل الموجود."
    },
    "INVALID_DATA": {
      "message": "البيانات المدخلة غير صحيحة",
      "hint": "راجع الحقول المطلوبة في الاستمارة وحاول مرة أخرى."
    }
  },
  "validationModes": {
    "draft": {
      "key": "draft",
      "label": "حفظ كمسودة",
      "description": "المسودة تقبل بيانات ناقصة، ولكن يجب أن تكون الصيغة صحيحة (رقم، تاريخ، رابط).",
      "requireRequiredFields": false,
      "enforceFormats": true,
      "enforceRanges": true,
      "requireFiles": false
    },
    "submit": {
      "key": "submit",
      "label": "تقديم الطلب",
      "description": "التقديم يفعّل كل القواعد: الحقول المطلوبة، الصيغ الصحيحة، الحدود، وملفات الإثبات.",
      "requireRequiredFields": true,
      "enforceFormats": true,
      "enforceRanges": true,
      "requireFiles": true
    }
  },
  "judgeProgress": {
    "statuses": {
      "NOT_STARTED": "not_started",
      "STARTED": "started",
      "FINISHED": "finished"
    },
    "values": [
      "not_started",
      "started",
      "finished"
    ],
    "labels": {
      "not_started": "لم يبدأ التحكيم",
      "started": "بدأ التحكيم",
      "finished": "أنهى التحكيم"
    },
    "colors": {
      "not_started": "gray",
      "started": "yellow",
      "finished": "green"
    },
    "transitions": {
      "not_started": {
        "next": [
          "started"
        ],
        "action": "بدء التحكيم",
        "description": "عندما تبدأ تقييم الطلب، تتغير حالته من «لم يبدأ التحكيم» إلى «بدأ التحكيم».",
        "reversible": false
      },
      "started": {
        "next": [
          "finished"
        ],
        "action": "إنهاء التحكيم",
        "description": "عند الانتهاء من التقييم، تتغير حالته من «بدأ التحكيم» إلى «أنهى التحكيم» ولا يمكن العودة بعد ذلك.",
        "reversible": false
      },
      "finished": {
        "next": [],
        "action": "لا يوجد انتقال",
        "description": "لقد أنهيت تحكيم هذا الطلب، ولا توجد حالة لاحقة بعده.",
        "reversible": false
      }
    }
  },
  "judgmentStatus": {
    "statuses": {
      "PENDING": "قيد المراجعة",
      "ACCEPTED": "مقبول",
      "REJECTED": "مرفوض",
      "REPLACED": "مستبدل"
    },
    "values": [
      "قيد المراجعة",
      "مقبول",
      "مرفوض",
      "مستبدل"
    ],
    "labels": {
      "قيد المراجعة": "قيد المراجعة",
      "مقبول": "مقبول",
      "مرفوض": "مرفوض",
      "مستبدل": "مستبدل"
    },
    "colors": {
      "قيد المراجعة": "gray",
      "مقبول": "green",
      "مرفوض": "red",
      "مستبدل": "purple"
    },
    "transitions": {
      "قيد المراجعة": {
        "next": [
          "مقبول",
          "مرفوض"
        ],
        "action": "حكم على التقييم",
        "description": "تتغير حالة الحكم من «قيد المراجعة» إلى «مقبول» أو «مرفوض» حسب قرار اللجنة.",
        "reversible": true
      },
      "مقبول": {
        "next": [
          "مرفوض",
          "قيد المراجعة"
        ],
        "action": "تعديل الحكم",
        "description": "تتغير حالة الحكم من «مقبول». يمكنك إعادتها إلى «قيد المراجعة» أو تنحويلها إلى «مرفوض».",
        "reversible": true
      },
      "مرفوض": {
        "next": [
          "مقبول",
          "قيد المراجعة"
        ],
        "action": "تعديل الحكم",
        "description": "تتغير حالة الحكم من «مرفوض». يمكنك إعادتها إلى «قيد المراجعة» أو تنحويلها إلى «مقبول».",
        "reversible": true
      },
      "مستبدل": {
        "next": [],
        "action": "لا يوجد انتقال",
        "description": "قد استُبدل هذا المحكّم، فلا توجد حالة أخرى له على هذا الطلب.",
        "reversible": false
      }
    }
  },
  "communityActivityTitles": [
    "المشاركة في إعداد وتنفيذ البرامج الدراسية",
    "المشاريع القومية",
    "برامج ذات مردود مجتمعي",
    "القوافل",
    "عضوية لجان علمية بالجامعة أو خارجها",
    "استشارات وخدمات مجتمعية",
    "الاشتراك في جمعيات خيرية ومنظمات المجتمع المدني",
    "مشاركة في أعمال إنشائية",
    "المشاركة في أعمال الجودة",
    "مدير وحدة الجودة بالكلية",
    "رئيس معيار",
    "عضو بأحد المعايير",
    "الأنشطة الجامعية",
    "عضوية لجان ترقيات",
    "مناصب إدارية",
  ],
  "administrativePositions": [
    "رئيس جامعة",
    "نائب رئيس جامعة",
    "مناصب مرموقة خارج الجامعة",
    "عميد كلية",
    "وكيل كلية",
    "رئيس قسم",
    "مدير برنامج أكاديمي"
  ],
  "administrativePositionParent": "مناصب إدارية",
  "forms": {
    "scientificPublishing": {
      "key": "scientificPublishing",
      "title": "جائزة مساهمة تكليف النشر العلمي",
      "maxEntries": 3,
      "fields": {
        "awardId": {
          "type": "objectId",
          "required": true,
          "requiredOnSubmit": true,
          "label": "الجائزة",
          "hint": "اختر الجائزة المتاحة للتقديم من القائمة.",
          "messages": {
            "required": "الجائزة مطلوبة"
          }
        },
        "status": {
          "type": "enum",
          "label": "حالة الطلب",
          "allowedValues": [
            "draft",
            "pending"
          ],
          "hint": "اختر «مسودة» للحفظ بدون تقديم، أو «معلّق» لتقديم الطلب.",
          "required": true,
          "messages": {
            "required": "حالة الطلب مطلوب",
            "allowedValues": "حالة الطلب غير صالح، القيم المسموحة: draft، pending"
          }
        },
        "internationalResearchEvaluation": {
          "type": "array",
          "label": "قائمة الأبحاث العلمية",
          "maxItems": 3,
          "minItemsOnSubmit": 1,
          "hint": "أضف بحثًا واحدًا على الأقل، وبحد أقصى 3 أبحاث.",
          "messages": {
            "required": "قائمة الأبحاث العلمية مطلوبة",
            "maxItems": "قائمة الأبحاث العلمية يجب ألا تتجاوز 3 عنصر",
            "minItems": "قائمة الأبحاث العلمية يجب أن تحتوي على 1 على الأقل"
          }
        },
        "internationalResearchEvaluation.*.journalTitle": {
          "type": "text",
          "label": "عنوان المجلة",
          "maxLength": 500,
          "hint": "اكتب الاسم الكامل للمجلة كما هو منشور (حتى 500 حرف).",
          "requiredOnSubmit": true,
          "messages": {
            "required": "عنوان المجلة مطلوب",
            "maxLength": "عنوان المجلة طويل جداً: الحد الأقصى 500 حرف",
            "type": "عنوان المجلة يجب أن يكون نصاً"
          }
        },
        "internationalResearchEvaluation.*.journalUrl": {
          "type": "text",
          "format": "url",
          "pattern": "httpUrl",
          "label": "رابط المجلة",
          "maxLength": 2048,
          "hint": "أدخل رابط المجلة كاملًا ويبدأ بـ http:// أو https://.",
          "requiredOnSubmit": true,
          "messages": {
            "required": "رابط المجلة مطلوب",
            "maxLength": "رابط المجلة طويل جداً: الحد الأقصى 2048 حرف",
            "type": "رابط المجلة يجب أن يكون نصاً",
            "pattern": "رابط المجلة غير صالح — رابط كامل يبدأ بـ http:// أو https:// (مثال: https://example.com)",
            "format": "رابط المجلة غير صالح، يجب أن يكون رابطاً كاملاً يبدأ بـ http:// أو https://"
          }
        },
        "internationalResearchEvaluation.*.isDrafted": {
          "type": "boolean",
          "label": "مسودة",
          "hint": "فعّل الخيار إذا كان ينطبق عليك.",
          "messages": {
            "required": "مسودة مطلوب"
          }
        },
        "internationalResearchEvaluation.*.wosClassification": {
          "type": "object",
          "label": "تصنيف WOS",
          "fields": {
            "active": {
              "type": "boolean",
              "label": "مفعّل",
              "hint": "فعّل الخيار إذا كان ينطبق عليك.",
              "messages": {
                "required": "مفعّل مطلوب"
              }
            },
            "wosQuartile": {
              "type": "enum",
              "label": "ربع WOS",
              "allowedValues": [
                "q1",
                "q2",
                "q3",
                "q4",
                "other"
              ],
              "hint": "اختر ربع WOS من: q1، q2، q3، q4، other.",
              "messages": {
                "required": "ربع WOS مطلوب",
                "allowedValues": "ربع WOS غير صالح، القيم المسموحة: q1، q2، q3، q4، other"
              }
            }
          },
          "messages": {
            "required": "تصنيف WOS مطلوب"
          }
        },
        "internationalResearchEvaluation.*.scopusClassification": {
          "type": "object",
          "label": "تصنيف Scopus",
          "fields": {
            "active": {
              "type": "boolean",
              "label": "مفعّل",
              "hint": "فعّل الخيار إذا كان ينطبق عليك.",
              "messages": {
                "required": "مفعّل مطلوب"
              }
            },
            "scopusQuartile": {
              "type": "enum",
              "label": "ربع Scopus",
              "allowedValues": [
                "q1",
                "q2",
                "q3",
                "q4",
                "other"
              ],
              "hint": "اختر ربع Scopus من: q1، q2، q3، q4، other.",
              "messages": {
                "required": "ربع Scopus مطلوب",
                "allowedValues": "ربع Scopus غير صالح، القيم المسموحة: q1، q2، q3، q4، other"
              }
            }
          },
          "messages": {
            "required": "تصنيف Scopus مطلوب"
          }
        },
        "internationalResearchEvaluation.*.journalRole": {
          "type": "enum",
          "label": "دور الباحث",
          "allowedValues": [
            "باحث اول",
            "باحث مراسل",
            "غير ذلك"
          ],
          "hint": "اختر دورك في البحث: باحث اول، باحث مراسل، غير ذلك.",
          "requiredOnSubmit": true,
          "messages": {
            "required": "دور الباحث مطلوب",
            "allowedValues": "دور الباحث غير صالح، القيم المسموحة: باحث اول، باحث مراسل، غير ذلك"
          }
        },
        "internationalResearchEvaluation.*.researchTitle": {
          "type": "text",
          "label": "عنوان البحث",
          "maxLength": 500,
          "hint": "اكتب عنوان البحث كاملًا كما هو منشور (حتى 500 حرف).",
          "requiredOnSubmit": true,
          "messages": {
            "required": "عنوان البحث مطلوب",
            "maxLength": "عنوان البحث طويل جداً: الحد الأقصى 500 حرف",
            "type": "عنوان البحث يجب أن يكون نصاً"
          }
        },
        "internationalResearchEvaluation.*.researchUrl": {
          "type": "text",
          "format": "url",
          "pattern": "httpUrl",
          "label": "رابط البحث",
          "maxLength": 2048,
          "hint": "أدخل رابط البحث كاملًا ويبدأ بـ http:// أو https://.",
          "requiredOnSubmit": true,
          "messages": {
            "required": "رابط البحث مطلوب",
            "maxLength": "رابط البحث طويل جداً: الحد الأقصى 2048 حرف",
            "type": "رابط البحث يجب أن يكون نصاً",
            "pattern": "رابط البحث غير صالح — رابط كامل يبدأ بـ http:// أو https:// (مثال: https://example.com)",
            "format": "رابط البحث غير صالح، يجب أن يكون رابطاً كاملاً يبدأ بـ http:// أو https://"
          }
        },
        "internationalResearchEvaluation.*.researchAuthors": {
          "type": "array",
          "label": "قائمة المؤلفين",
          "maxItems": 50,
          "minItemsOnSubmit": 1,
          "rule": "unique",
          "hint": "أضف مؤلفًا واحدًا على الأقل، وكل مؤلف مرة واحدة فقط (حتى 50 مؤلفًا).",
          "messages": {
            "required": "قائمة المؤلفين مطلوبة",
            "duplicate": "قائمة المؤلفين تحتوي تكرارًا — كل عنصر يُكتب مرة واحدة",
            "maxItems": "قائمة المؤلفين يجب ألا تتجاوز 50 عنصر",
            "minItems": "قائمة المؤلفين يجب أن تحتوي على 1 على الأقل"
          }
        },
        "internationalResearchEvaluation.*.publishDate": {
          "type": "date",
          "format": "YYYY-MM-DD",
          "pattern": "isoDate",
          "label": "تاريخ النشر",
          "hint": "استخدم صيغة YYYY-MM-DD، مثال: 2026-09-30.",
          "requiredOnSubmit": true,
          "messages": {
            "required": "تاريخ النشر مطلوب",
            "pattern": "تاريخ النشر غير صالح — تاريخ بصيغة YYYY-MM-DD (مثال: 2026-09-30)",
            "format": "تاريخ النشر غير صالح، الصيغة المطلوبة YYYY-MM-DD (مثال: 2026-09-30)"
          }
        },
        "internationalResearchEvaluation.*.journal_ISSN": {
          "type": "text",
          "label": "رقم المجلة",
          "maxLength": 100,
          "hint": "أدخل رقم ISSN كما هو مكتوب على المجلة (حتى 100 حرف).",
          "requiredOnSubmit": true,
          "messages": {
            "required": "رقم المجلة مطلوب",
            "maxLength": "رقم المجلة طويل جداً: الحد الأقصى 100 حرف",
            "type": "رقم المجلة يجب أن يكون نصاً"
          }
        },
        "internationalResearchEvaluation.*.pageCountFrom": {
          "type": "text",
          "label": "رقم الصفحة الابتدائية",
          "maxLength": 20,
          "hint": "أدخل رقم الصفحة الابتدائية بالأرقام (حتى 20 خانة).",
          "requiredOnSubmit": true,
          "messages": {
            "required": "رقم الصفحة الابتدائية مطلوب",
            "maxLength": "رقم الصفحة الابتدائية طويل جداً: الحد الأقصى 20 حرف",
            "type": "رقم الصفحة الابتدائية يجب أن يكون نصاً"
          }
        },
        "internationalResearchEvaluation.*.pageCountTo": {
          "type": "text",
          "label": "رقم الصفحة النهائية",
          "maxLength": 20,
          "hint": "أدخل رقم الصفحة النهائية بالأرقام، ويجب ألا يقل عن الابتدائية.",
          "requiredOnSubmit": true,
          "rule": "pageRange",
          "messages": {
            "required": "رقم الصفحة النهائية مطلوب",
            "maxLength": "رقم الصفحة النهائية طويل جداً: الحد الأقصى 20 حرف",
            "type": "رقم الصفحة النهائية يجب أن يكون نصاً",
            "pageRange": "رقم الصفحة الابتدائية يجب أن يكون أصغر من أو يساوي رقم الصفحة النهائية"
          }
        },
        "internationalResearchEvaluation.*.DOIFactor": {
          "type": "text",
          "label": "DOI",
          "maxLength": 255,
          "hint": "أدخل DOI كاملًا إن وُجد (حتى 255 حرفًا).",
          "requiredOnSubmit": true,
          "messages": {
            "required": "DOI مطلوب",
            "maxLength": "DOI طويل جداً: الحد الأقصى 255 حرف",
            "type": "DOI يجب أن يكون نصاً"
          }
        },
        "internationalResearchEvaluation.*.impactFactor": {
          "type": "number",
          "label": "معامل التأثير",
          "min": 0,
          "integer": false,
          "hint": "أدخل معامل التأثير كرقم غير سالب، مثال: 2.5.",
          "messages": {
            "required": "معامل التأثير مطلوب",
            "min": "معامل التأثير أقل من الحد الأدنى المسموح (0)",
            "type": "معامل التأثير يجب أن يكون رقماً"
          }
        },
        "internationalResearchEvaluation.*.attachments.invoiceFile": {
          "type": "file",
          "label": "ملف الفاتورة",
          "hint": "ارفع ملف الفاتورة (PDF أو JPG/PNG، بحد أقصى 100 ميجابايت).",
          "messages": {
            "required": "ملف الفاتورة مطلوب"
          }
        },
        "internationalResearchEvaluation.*.attachments.confirmationFile": {
          "type": "file",
          "label": "ملف تأكيد الفاتورة",
          "hint": "ارفع ملف تأكيد الفاتورة (PDF أو JPG/PNG، بحد أقصى 100 ميجابايت).",
          "messages": {
            "required": "ملف تأكيد الفاتورة مطلوب"
          }
        },
        "internationalResearchEvaluation.*.attachments.declarationFile": {
          "type": "file",
          "label": "ملف الإقرار",
          "hint": "ارفع ملف الإقرار (PDF أو JPG/PNG، بحد أقصى 100 ميجابايت).",
          "messages": {
            "required": "ملف الإقرار مطلوب"
          }
        },
        "internationalResearchEvaluation.*.financialDetails": {
          "type": "object",
          "label": "التفاصيل المالية",
          "fields": {
            "isPaidByApplicant": {
              "type": "boolean",
              "label": "هل دفع المتقدم الرسوم",
              "hint": "فعّل الخيار إذا كان ينطبق عليك.",
              "messages": {
                "required": "هل دفع المتقدم الرسوم مطلوب"
              }
            },
            "payment": {
              "type": "object",
              "label": "بيانات الدفع",
              "fields": {
                "valueNumber": {
                  "type": "number",
                  "label": "قيمة الدفع",
                  "min": 0,
                  "integer": false,
                  "hint": "أدخل قيمة الدفع كرقم غير سالب.",
                  "messages": {
                    "required": "قيمة الدفع مطلوبة",
                    "min": "قيمة الدفع أقل من الحد الأدنى المسموح (0)",
                    "type": "قيمة الدفع يجب أن يكون رقماً"
                  }
                },
                "valueWords": {
                  "type": "text",
                  "label": "قيمة الدفع بالحروف",
                  "maxLength": 255,
                  "hint": "اكتب قيمة الدفع بالحروف كما هي في الإيصال.",
                  "messages": {
                    "required": "قيمة الدفع بالحروف مطلوبة",
                    "maxLength": "قيمة الدفع بالحروف طويل جداً: الحد الأقصى 255 حرف",
                    "type": "قيمة الدفع بالحروف يجب أن يكون نصاً"
                  }
                },
                "currency": {
                  "type": "enum",
                  "label": "العملة",
                  "allowedValues": [
                    "USD",
                    "EUR",
                    "CHF",
                    "GBP",
                    "JPY",
                    "EGP",
                    "SAR"
                  ],
                  "hint": "اختر العملة من: USD، EUR، CHF، GBP، JPY، EGP، SAR.",
                  "messages": {
                    "required": "العملة مطلوبة",
                    "allowedValues": "العملة غير صالح، القيم المسموحة: USD، EUR، CHF، GBP، JPY، EGP، SAR"
                  }
                },
                "date": {
                  "type": "date",
                  "format": "YYYY-MM-DD",
                  "pattern": "isoDate",
                  "label": "تاريخ الدفع",
                  "hint": "استخدم صيغة YYYY-MM-DD، مثال: 2026-09-30.",
                  "messages": {
                    "required": "تاريخ الدفع مطلوب",
                    "pattern": "تاريخ الدفع غير صالح — تاريخ بصيغة YYYY-MM-DD (مثال: 2026-09-30)",
                    "format": "تاريخ الدفع غير صالح، الصيغة المطلوبة YYYY-MM-DD (مثال: 2026-09-30)"
                  }
                },
                "name": {
                  "type": "text",
                  "label": "اسم المستلم",
                  "maxLength": 255,
                  "hint": "اكتب اسم المستلم كما هو في الإيصال.",
                  "messages": {
                    "required": "اسم المستلم مطلوبة",
                    "maxLength": "اسم المستلم طويل جداً: الحد الأقصى 255 حرف",
                    "type": "اسم المستلم يجب أن يكون نصاً"
                  }
                },
                "receiptNumber": {
                  "type": "text",
                  "label": "رقم الإيصال",
                  "maxLength": 100,
                  "hint": "أدخل رقم الإيصال (حتى 100 حرف).",
                  "messages": {
                    "required": "رقم الإيصال مطلوبة",
                    "maxLength": "رقم الإيصال طويل جداً: الحد الأقصى 100 حرف",
                    "type": "رقم الإيصال يجب أن يكون نصاً"
                  }
                },
                "method": {
                  "type": "enum",
                  "label": "طريقة الدفع",
                  "allowedValues": [
                    "نقدي",
                    "تحويل من حساب",
                    "فيزا"
                  ],
                  "hint": "اختر طريقة الدفع من: نقدي، تحويل من حساب، فيزا.",
                  "messages": {
                    "required": "طريقة الدفع مطلوبة",
                    "allowedValues": "طريقة الدفع غير صالح، القيم المسموحة: نقدي، تحويل من حساب، فيزا"
                  }
                }
              },
              "messages": {
                "required": "بيانات الدفع مطلوبة"
              }
            }
          },
          "messages": {
            "required": "التفاصيل المالية مطلوبة"
          }
        }
      }
    },
    "superiority": {
      "key": "superiority",
      "title": "جائزة الجامعة للتفوق",
      "maxEntries": 6,
      "fields": {
        "awardId": {
          "type": "objectId",
          "required": true,
          "requiredOnSubmit": true,
          "label": "الجائزة",
          "hint": "اختر الجائزة المتاحة للتقديم من القائمة.",
          "messages": {
            "required": "الجائزة مطلوبة"
          }
        },
        "status": {
          "type": "enum",
          "label": "حالة الطلب",
          "allowedValues": [
            "draft",
            "pending"
          ],
          "hint": "اختر «مسودة» للحفظ بدون تقديم، أو «معلّق» لتقديم الطلب.",
          "required": true,
          "messages": {
            "required": "حالة الطلب مطلوب",
            "allowedValues": "حالة الطلب غير صالح، القيم المسموحة: draft، pending"
          }
        },
        "internationalResearchEvaluation": {
          "type": "array",
          "label": "قائمة الأبحاث العلمية",
          "maxItems": 6,
          "minItemsOnSubmit": 1,
          "hint": "أضف بحثًا واحدًا على الأقل، وبحد أقصى 6 أبحاث.",
          "messages": {
            "required": "قائمة الأبحاث العلمية مطلوبة",
            "maxItems": "قائمة الأبحاث العلمية يجب ألا تتجاوز 6 عنصر",
            "minItems": "قائمة الأبحاث العلمية يجب أن تحتوي على 1 على الأقل"
          }
        },
        "internationalResearchEvaluation.*.journalTitle": {
          "type": "text",
          "label": "عنوان المجلة",
          "maxLength": 500,
          "hint": "اكتب الاسم الكامل للمجلة كما هو منشور (حتى 500 حرف).",
          "requiredOnSubmit": true,
          "messages": {
            "required": "عنوان المجلة مطلوب",
            "maxLength": "عنوان المجلة طويل جداً: الحد الأقصى 500 حرف",
            "type": "عنوان المجلة يجب أن يكون نصاً"
          }
        },
        "internationalResearchEvaluation.*.journalUrl": {
          "type": "text",
          "format": "url",
          "pattern": "httpUrl",
          "label": "رابط المجلة",
          "maxLength": 2048,
          "hint": "أدخل رابط المجلة كاملًا ويبدأ بـ http:// أو https://.",
          "requiredOnSubmit": true,
          "messages": {
            "required": "رابط المجلة مطلوب",
            "maxLength": "رابط المجلة طويل جداً: الحد الأقصى 2048 حرف",
            "type": "رابط المجلة يجب أن يكون نصاً",
            "pattern": "رابط المجلة غير صالح — رابط كامل يبدأ بـ http:// أو https:// (مثال: https://example.com)",
            "format": "رابط المجلة غير صالح، يجب أن يكون رابطاً كاملاً يبدأ بـ http:// أو https://"
          }
        },
        "internationalResearchEvaluation.*.wosClassification": {
          "type": "object",
          "label": "تصنيف WOS",
          "fields": {
            "active": {
              "type": "boolean",
              "label": "مفعّل",
              "hint": "فعّل الخيار إذا كان ينطبق عليك.",
              "messages": {
                "required": "مفعّل مطلوب"
              }
            },
            "wosQuartile": {
              "type": "enum",
              "label": "ربع WOS",
              "allowedValues": [
                "q1",
                "q2",
                "q3",
                "q4",
                "other"
              ],
              "hint": "اختر ربع WOS من: q1، q2، q3، q4، other.",
              "messages": {
                "required": "ربع WOS مطلوب",
                "allowedValues": "ربع WOS غير صالح، القيم المسموحة: q1، q2، q3، q4، other"
              }
            }
          },
          "messages": {
            "required": "تصنيف WOS مطلوب"
          }
        },
        "internationalResearchEvaluation.*.journalRole": {
          "type": "enum",
          "label": "دور الباحث",
          "allowedValues": [
            "باحث اول",
            "باحث مراسل",
            "غير ذلك"
          ],
          "hint": "اختر دورك في البحث: باحث اول، باحث مراسل، غير ذلك.",
          "requiredOnSubmit": true,
          "messages": {
            "required": "دور الباحث مطلوب",
            "allowedValues": "دور الباحث غير صالح، القيم المسموحة: باحث اول، باحث مراسل، غير ذلك"
          }
        },
        "internationalResearchEvaluation.*.researchTitle": {
          "type": "text",
          "label": "عنوان البحث",
          "maxLength": 500,
          "hint": "اكتب عنوان البحث كاملًا كما هو منشور (حتى 500 حرف).",
          "requiredOnSubmit": true,
          "messages": {
            "required": "عنوان البحث مطلوب",
            "maxLength": "عنوان البحث طويل جداً: الحد الأقصى 500 حرف",
            "type": "عنوان البحث يجب أن يكون نصاً"
          }
        },
        "internationalResearchEvaluation.*.researchUrl": {
          "type": "text",
          "format": "url",
          "pattern": "httpUrl",
          "label": "رابط البحث",
          "maxLength": 2048,
          "hint": "أدخل رابط البحث كاملًا ويبدأ بـ http:// أو https://.",
          "requiredOnSubmit": true,
          "messages": {
            "required": "رابط البحث مطلوب",
            "maxLength": "رابط البحث طويل جداً: الحد الأقصى 2048 حرف",
            "type": "رابط البحث يجب أن يكون نصاً",
            "pattern": "رابط البحث غير صالح — رابط كامل يبدأ بـ http:// أو https:// (مثال: https://example.com)",
            "format": "رابط البحث غير صالح، يجب أن يكون رابطاً كاملاً يبدأ بـ http:// أو https://"
          }
        },
        "internationalResearchEvaluation.*.researchAuthors": {
          "type": "array",
          "label": "قائمة المؤلفين",
          "maxItems": 50,
          "minItemsOnSubmit": 1,
          "rule": "unique",
          "hint": "أضف مؤلفًا واحدًا على الأقل، وكل مؤلف مرة واحدة فقط (حتى 50 مؤلفًا).",
          "messages": {
            "required": "قائمة المؤلفين مطلوبة",
            "duplicate": "قائمة المؤلفين تحتوي تكرارًا — كل عنصر يُكتب مرة واحدة",
            "maxItems": "قائمة المؤلفين يجب ألا تتجاوز 50 عنصر",
            "minItems": "قائمة المؤلفين يجب أن تحتوي على 1 على الأقل"
          }
        },
        "internationalResearchEvaluation.*.publishDate": {
          "type": "date",
          "format": "YYYY-MM-DD",
          "pattern": "isoDate",
          "label": "تاريخ النشر",
          "hint": "استخدم صيغة YYYY-MM-DD، مثال: 2026-09-30.",
          "requiredOnSubmit": true,
          "messages": {
            "required": "تاريخ النشر مطلوب",
            "pattern": "تاريخ النشر غير صالح — تاريخ بصيغة YYYY-MM-DD (مثال: 2026-09-30)",
            "format": "تاريخ النشر غير صالح، الصيغة المطلوبة YYYY-MM-DD (مثال: 2026-09-30)"
          }
        },
        "internationalResearchEvaluation.*.journal_ISSN": {
          "type": "text",
          "label": "رقم المجلة",
          "maxLength": 100,
          "hint": "أدخل رقم ISSN كما هو مكتوب على المجلة (حتى 100 حرف).",
          "requiredOnSubmit": true,
          "messages": {
            "required": "رقم المجلة مطلوب",
            "maxLength": "رقم المجلة طويل جداً: الحد الأقصى 100 حرف",
            "type": "رقم المجلة يجب أن يكون نصاً"
          }
        },
        "internationalResearchEvaluation.*.pageCountFrom": {
          "type": "text",
          "label": "رقم الصفحة الابتدائية",
          "maxLength": 20,
          "hint": "أدخل رقم الصفحة الابتدائية بالأرقام (حتى 20 خانة).",
          "requiredOnSubmit": true,
          "messages": {
            "required": "رقم الصفحة الابتدائية مطلوب",
            "maxLength": "رقم الصفحة الابتدائية طويل جداً: الحد الأقصى 20 حرف",
            "type": "رقم الصفحة الابتدائية يجب أن يكون نصاً"
          }
        },
        "internationalResearchEvaluation.*.pageCountTo": {
          "type": "text",
          "label": "رقم الصفحة النهائية",
          "maxLength": 20,
          "hint": "أدخل رقم الصفحة النهائية بالأرقام، ويجب ألا يقل عن الابتدائية.",
          "requiredOnSubmit": true,
          "rule": "pageRange",
          "messages": {
            "required": "رقم الصفحة النهائية مطلوب",
            "maxLength": "رقم الصفحة النهائية طويل جداً: الحد الأقصى 20 حرف",
            "type": "رقم الصفحة النهائية يجب أن يكون نصاً",
            "pageRange": "رقم الصفحة الابتدائية يجب أن يكون أصغر من أو يساوي رقم الصفحة النهائية"
          }
        },
        "internationalResearchEvaluation.*.DOIFactor": {
          "type": "text",
          "label": "DOI",
          "maxLength": 255,
          "hint": "أدخل DOI كاملًا إن وُجد (حتى 255 حرفًا).",
          "requiredOnSubmit": true,
          "messages": {
            "required": "DOI مطلوب",
            "maxLength": "DOI طويل جداً: الحد الأقصى 255 حرف",
            "type": "DOI يجب أن يكون نصاً"
          }
        },
        "internationalResearchEvaluation.*.impactFactor": {
          "type": "number",
          "label": "معامل التأثير",
          "min": 0,
          "integer": false,
          "hint": "أدخل معامل التأثير كرقم غير سالب، مثال: 2.5.",
          "requiredOnSubmit": true,
          "messages": {
            "required": "معامل التأثير مطلوب",
            "min": "معامل التأثير أقل من الحد الأدنى المسموح (0)",
            "type": "معامل التأثير يجب أن يكون رقماً"
          }
        },
        "internationalPublishing": {
          "type": "object",
          "label": "النشر العلمي الدولي",
          "fields": {
            "hIndex": {
              "type": "number",
              "label": "معامل h-index",
              "min": 0,
              "integer": true,
              "hint": "أدخل معامل h-index كرقم صحيح غير سالب.",
              "messages": {
                "required": "معامل h-index مطلوب",
                "min": "معامل h-index أقل من الحد الأدنى المسموح (0)",
                "type": "معامل h-index يجب أن يكون رقماً",
                "integer": "معامل h-index يجب أن يكون رقماً صحيحاً بدون كسور"
              }
            },
            "citations": {
              "type": "number",
              "label": "عدد الاقتباسات",
              "min": 0,
              "integer": true,
              "hint": "أدخل عدد الاقتباسات كرقم صحيح غير سالب.",
              "messages": {
                "required": "عدد الاقتباسات مطلوب",
                "min": "عدد الاقتباسات أقل من الحد الأدنى المسموح (0)",
                "type": "عدد الاقتباسات يجب أن يكون رقماً",
                "integer": "عدد الاقتباسات يجب أن يكون رقماً صحيحاً بدون كسور"
              }
            },
            "image": {
              "type": "file",
              "label": "ملف الإثبات",
              "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
              "messages": {
                "required": "ملف الإثبات مطلوب"
              }
            }
          },
          "messages": {
            "required": "النشر العلمي الدولي مطلوبة"
          }
        },
        "scientificActivity": {
          "type": "object",
          "label": "النشاط العلمي",
          "fields": {
            "awardsGrantsPatents": {
              "type": "object",
              "label": "الجوائز والمنح وبراءات الاختراع",
              "fields": {
                "isGlobal": {
                  "type": "object",
                  "label": "جوائز عالمية",
                  "fields": {
                    "active": {
                      "type": "boolean",
                      "label": "مفعّل",
                      "hint": "فعّل الخيار إذا كان ينطبق عليك.",
                      "messages": {
                        "required": "مفعّل مطلوب"
                      }
                    },
                    "award": {
                      "type": "object",
                      "label": "award",
                      "fields": {
                        "active": {
                          "type": "boolean",
                          "label": "مفعّل",
                          "hint": "فعّل الخيار إذا كان ينطبق عليك.",
                          "messages": {
                            "required": "مفعّل مطلوب"
                          }
                        },
                        "count": {
                          "type": "number",
                          "label": "العدد",
                          "min": 0,
                          "integer": true,
                          "hint": "أدخل عددًا صحيحًا غير سالب.",
                          "messages": {
                            "required": "العدد مطلوب",
                            "min": "العدد أقل من الحد الأدنى المسموح (0)",
                            "type": "العدد يجب أن يكون رقماً",
                            "integer": "العدد يجب أن يكون رقماً صحيحاً بدون كسور"
                          }
                        },
                        "pdf": {
                          "type": "file",
                          "label": "ملف الإثبات",
                          "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                          "messages": {
                            "required": "ملف الإثبات مطلوب"
                          }
                        },
                        "image": {
                          "type": "file",
                          "label": "صورة الإثبات",
                          "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                          "messages": {
                            "required": "صورة الإثبات مطلوب"
                          }
                        }
                      },
                      "messages": {
                        "required": "award مطلوب"
                      }
                    },
                    "grants": {
                      "type": "object",
                      "label": "grants",
                      "fields": {
                        "active": {
                          "type": "boolean",
                          "label": "مفعّل",
                          "hint": "فعّل الخيار إذا كان ينطبق عليك.",
                          "messages": {
                            "required": "مفعّل مطلوب"
                          }
                        },
                        "count": {
                          "type": "number",
                          "label": "العدد",
                          "min": 0,
                          "integer": true,
                          "hint": "أدخل عددًا صحيحًا غير سالب.",
                          "messages": {
                            "required": "العدد مطلوب",
                            "min": "العدد أقل من الحد الأدنى المسموح (0)",
                            "type": "العدد يجب أن يكون رقماً",
                            "integer": "العدد يجب أن يكون رقماً صحيحاً بدون كسور"
                          }
                        },
                        "pdf": {
                          "type": "file",
                          "label": "ملف الإثبات",
                          "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                          "messages": {
                            "required": "ملف الإثبات مطلوب"
                          }
                        },
                        "image": {
                          "type": "file",
                          "label": "صورة الإثبات",
                          "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                          "messages": {
                            "required": "صورة الإثبات مطلوب"
                          }
                        }
                      },
                      "messages": {
                        "required": "grants مطلوب"
                      }
                    },
                    "patents": {
                      "type": "object",
                      "label": "patents",
                      "fields": {
                        "active": {
                          "type": "boolean",
                          "label": "مفعّل",
                          "hint": "فعّل الخيار إذا كان ينطبق عليك.",
                          "messages": {
                            "required": "مفعّل مطلوب"
                          }
                        },
                        "count": {
                          "type": "number",
                          "label": "العدد",
                          "min": 0,
                          "integer": true,
                          "hint": "أدخل عددًا صحيحًا غير سالب.",
                          "messages": {
                            "required": "العدد مطلوب",
                            "min": "العدد أقل من الحد الأدنى المسموح (0)",
                            "type": "العدد يجب أن يكون رقماً",
                            "integer": "العدد يجب أن يكون رقماً صحيحاً بدون كسور"
                          }
                        },
                        "pdf": {
                          "type": "file",
                          "label": "ملف الإثبات",
                          "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                          "messages": {
                            "required": "ملف الإثبات مطلوب"
                          }
                        },
                        "image": {
                          "type": "file",
                          "label": "صورة الإثبات",
                          "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                          "messages": {
                            "required": "صورة الإثبات مطلوب"
                          }
                        }
                      },
                      "messages": {
                        "required": "patents مطلوب"
                      }
                    }
                  },
                  "messages": {
                    "required": "جوائز عالمية مطلوب"
                  }
                },
                "isRegional": {
                  "type": "object",
                  "label": "جوائز إقليمية",
                  "fields": {
                    "active": {
                      "type": "boolean",
                      "label": "مفعّل",
                      "hint": "فعّل الخيار إذا كان ينطبق عليك.",
                      "messages": {
                        "required": "مفعّل مطلوب"
                      }
                    },
                    "award": {
                      "type": "object",
                      "label": "award",
                      "fields": {
                        "active": {
                          "type": "boolean",
                          "label": "مفعّل",
                          "hint": "فعّل الخيار إذا كان ينطبق عليك.",
                          "messages": {
                            "required": "مفعّل مطلوب"
                          }
                        },
                        "count": {
                          "type": "number",
                          "label": "العدد",
                          "min": 0,
                          "integer": true,
                          "hint": "أدخل عددًا صحيحًا غير سالب.",
                          "messages": {
                            "required": "العدد مطلوب",
                            "min": "العدد أقل من الحد الأدنى المسموح (0)",
                            "type": "العدد يجب أن يكون رقماً",
                            "integer": "العدد يجب أن يكون رقماً صحيحاً بدون كسور"
                          }
                        },
                        "pdf": {
                          "type": "file",
                          "label": "ملف الإثبات",
                          "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                          "messages": {
                            "required": "ملف الإثبات مطلوب"
                          }
                        },
                        "image": {
                          "type": "file",
                          "label": "صورة الإثبات",
                          "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                          "messages": {
                            "required": "صورة الإثبات مطلوب"
                          }
                        }
                      },
                      "messages": {
                        "required": "award مطلوب"
                      }
                    },
                    "grants": {
                      "type": "object",
                      "label": "grants",
                      "fields": {
                        "active": {
                          "type": "boolean",
                          "label": "مفعّل",
                          "hint": "فعّل الخيار إذا كان ينطبق عليك.",
                          "messages": {
                            "required": "مفعّل مطلوب"
                          }
                        },
                        "count": {
                          "type": "number",
                          "label": "العدد",
                          "min": 0,
                          "integer": true,
                          "hint": "أدخل عددًا صحيحًا غير سالب.",
                          "messages": {
                            "required": "العدد مطلوب",
                            "min": "العدد أقل من الحد الأدنى المسموح (0)",
                            "type": "العدد يجب أن يكون رقماً",
                            "integer": "العدد يجب أن يكون رقماً صحيحاً بدون كسور"
                          }
                        },
                        "pdf": {
                          "type": "file",
                          "label": "ملف الإثبات",
                          "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                          "messages": {
                            "required": "ملف الإثبات مطلوب"
                          }
                        },
                        "image": {
                          "type": "file",
                          "label": "صورة الإثبات",
                          "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                          "messages": {
                            "required": "صورة الإثبات مطلوب"
                          }
                        }
                      },
                      "messages": {
                        "required": "grants مطلوب"
                      }
                    }
                  },
                  "messages": {
                    "required": "جوائز إقليمية مطلوب"
                  }
                },
                "isLocal": {
                  "type": "object",
                  "label": "جوائز محلية",
                  "fields": {
                    "active": {
                      "type": "boolean",
                      "label": "مفعّل",
                      "hint": "فعّل الخيار إذا كان ينطبق عليك.",
                      "messages": {
                        "required": "مفعّل مطلوب"
                      }
                    },
                    "award": {
                      "type": "object",
                      "label": "award",
                      "fields": {
                        "active": {
                          "type": "boolean",
                          "label": "مفعّل",
                          "hint": "فعّل الخيار إذا كان ينطبق عليك.",
                          "messages": {
                            "required": "مفعّل مطلوب"
                          }
                        },
                        "count": {
                          "type": "number",
                          "label": "العدد",
                          "min": 0,
                          "integer": true,
                          "hint": "أدخل عددًا صحيحًا غير سالب.",
                          "messages": {
                            "required": "العدد مطلوب",
                            "min": "العدد أقل من الحد الأدنى المسموح (0)",
                            "type": "العدد يجب أن يكون رقماً",
                            "integer": "العدد يجب أن يكون رقماً صحيحاً بدون كسور"
                          }
                        },
                        "pdf": {
                          "type": "file",
                          "label": "ملف الإثبات",
                          "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                          "messages": {
                            "required": "ملف الإثبات مطلوب"
                          }
                        },
                        "image": {
                          "type": "file",
                          "label": "صورة الإثبات",
                          "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                          "messages": {
                            "required": "صورة الإثبات مطلوب"
                          }
                        }
                      },
                      "messages": {
                        "required": "award مطلوب"
                      }
                    }
                  },
                  "messages": {
                    "required": "جوائز محلية مطلوب"
                  }
                }
              },
              "messages": {
                "required": "الجوائز والمنح وبراءات الاختراع مطلوبة"
              }
            },
            "scientificBodyMembership": {
              "type": "object",
              "label": "عضوية الهيئات العلمية",
              "fields": {
                "isInternational": {
                  "type": "object",
                  "label": "عضوية هيئة علمية دولية",
                  "fields": {
                    "active": {
                      "type": "boolean",
                      "label": "مفعّل",
                      "hint": "فعّل الخيار إذا كان ينطبق عليك.",
                      "messages": {
                        "required": "مفعّل مطلوب"
                      }
                    },
                    "count": {
                      "type": "number",
                      "label": "العدد",
                      "min": 0,
                      "integer": true,
                      "hint": "أدخل عددًا صحيحًا غير سالب.",
                      "messages": {
                        "required": "العدد مطلوب",
                        "min": "العدد أقل من الحد الأدنى المسموح (0)",
                        "type": "العدد يجب أن يكون رقماً",
                        "integer": "العدد يجب أن يكون رقماً صحيحاً بدون كسور"
                      }
                    },
                    "pdf": {
                      "type": "file",
                      "label": "ملف الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "ملف الإثبات مطلوب"
                      }
                    },
                    "image": {
                      "type": "file",
                      "label": "صورة الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "صورة الإثبات مطلوب"
                      }
                    }
                  },
                  "messages": {
                    "required": "عضوية هيئة علمية دولية مطلوب"
                  }
                },
                "isSpecial": {
                  "type": "object",
                  "label": "عضوية جمعية علمية متخصصة",
                  "fields": {
                    "active": {
                      "type": "boolean",
                      "label": "مفعّل",
                      "hint": "فعّل الخيار إذا كان ينطبق عليك.",
                      "messages": {
                        "required": "مفعّل مطلوب"
                      }
                    },
                    "count": {
                      "type": "number",
                      "label": "العدد",
                      "min": 0,
                      "integer": true,
                      "hint": "أدخل عددًا صحيحًا غير سالب.",
                      "messages": {
                        "required": "العدد مطلوب",
                        "min": "العدد أقل من الحد الأدنى المسموح (0)",
                        "type": "العدد يجب أن يكون رقماً",
                        "integer": "العدد يجب أن يكون رقماً صحيحاً بدون كسور"
                      }
                    },
                    "pdf": {
                      "type": "file",
                      "label": "ملف الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "ملف الإثبات مطلوب"
                      }
                    },
                    "image": {
                      "type": "file",
                      "label": "صورة الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "صورة الإثبات مطلوب"
                      }
                    }
                  },
                  "messages": {
                    "required": "عضوية جمعية علمية متخصصة مطلوب"
                  }
                },
                "isLocal": {
                  "type": "object",
                  "label": "عضوية هيئة علمية محلية",
                  "fields": {
                    "active": {
                      "type": "boolean",
                      "label": "مفعّل",
                      "hint": "فعّل الخيار إذا كان ينطبق عليك.",
                      "messages": {
                        "required": "مفعّل مطلوب"
                      }
                    },
                    "count": {
                      "type": "number",
                      "label": "العدد",
                      "min": 0,
                      "integer": true,
                      "hint": "أدخل عددًا صحيحًا غير سالب.",
                      "messages": {
                        "required": "العدد مطلوب",
                        "min": "العدد أقل من الحد الأدنى المسموح (0)",
                        "type": "العدد يجب أن يكون رقماً",
                        "integer": "العدد يجب أن يكون رقماً صحيحاً بدون كسور"
                      }
                    },
                    "pdf": {
                      "type": "file",
                      "label": "ملف الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "ملف الإثبات مطلوب"
                      }
                    },
                    "image": {
                      "type": "file",
                      "label": "صورة الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "صورة الإثبات مطلوب"
                      }
                    }
                  },
                  "messages": {
                    "required": "عضوية هيئة علمية محلية مطلوب"
                  }
                }
              },
              "messages": {
                "required": "عضوية الهيئات العلمية مطلوبة"
              }
            },
            "conferenceParticipation": {
              "type": "object",
              "label": "المشاركة في المؤتمرات",
              "fields": {
                "isInternationalConference": {
                  "type": "object",
                  "label": "مؤتمر دولي",
                  "fields": {
                    "active": {
                      "type": "boolean",
                      "label": "مفعّل",
                      "hint": "فعّل الخيار إذا كان ينطبق عليك.",
                      "messages": {
                        "required": "مفعّل مطلوب"
                      }
                    },
                    "count": {
                      "type": "number",
                      "label": "العدد",
                      "min": 0,
                      "integer": true,
                      "hint": "أدخل عددًا صحيحًا غير سالب.",
                      "messages": {
                        "required": "العدد مطلوب",
                        "min": "العدد أقل من الحد الأدنى المسموح (0)",
                        "type": "العدد يجب أن يكون رقماً",
                        "integer": "العدد يجب أن يكون رقماً صحيحاً بدون كسور"
                      }
                    },
                    "pdf": {
                      "type": "file",
                      "label": "ملف الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "ملف الإثبات مطلوب"
                      }
                    },
                    "image": {
                      "type": "file",
                      "label": "صورة الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "صورة الإثبات مطلوب"
                      }
                    }
                  },
                  "messages": {
                    "required": "مؤتمر دولي مطلوب"
                  }
                },
                "isLocalConference": {
                  "type": "object",
                  "label": "مؤتمر محلي",
                  "fields": {
                    "active": {
                      "type": "boolean",
                      "label": "مفعّل",
                      "hint": "فعّل الخيار إذا كان ينطبق عليك.",
                      "messages": {
                        "required": "مفعّل مطلوب"
                      }
                    },
                    "count": {
                      "type": "number",
                      "label": "العدد",
                      "min": 0,
                      "integer": true,
                      "hint": "أدخل عددًا صحيحًا غير سالب.",
                      "messages": {
                        "required": "العدد مطلوب",
                        "min": "العدد أقل من الحد الأدنى المسموح (0)",
                        "type": "العدد يجب أن يكون رقماً",
                        "integer": "العدد يجب أن يكون رقماً صحيحاً بدون كسور"
                      }
                    },
                    "pdf": {
                      "type": "file",
                      "label": "ملف الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "ملف الإثبات مطلوب"
                      }
                    },
                    "image": {
                      "type": "file",
                      "label": "صورة الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "صورة الإثبات مطلوب"
                      }
                    }
                  },
                  "messages": {
                    "required": "مؤتمر محلي مطلوب"
                  }
                },
                "isParticipatingConference": {
                  "type": "object",
                  "label": "مشاركة في مؤتمر",
                  "fields": {
                    "active": {
                      "type": "boolean",
                      "label": "مفعّل",
                      "hint": "فعّل الخيار إذا كان ينطبق عليك.",
                      "messages": {
                        "required": "مفعّل مطلوب"
                      }
                    },
                    "count": {
                      "type": "number",
                      "label": "العدد",
                      "min": 0,
                      "integer": true,
                      "hint": "أدخل عددًا صحيحًا غير سالب.",
                      "messages": {
                        "required": "العدد مطلوب",
                        "min": "العدد أقل من الحد الأدنى المسموح (0)",
                        "type": "العدد يجب أن يكون رقماً",
                        "integer": "العدد يجب أن يكون رقماً صحيحاً بدون كسور"
                      }
                    },
                    "pdf": {
                      "type": "file",
                      "label": "ملف الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "ملف الإثبات مطلوب"
                      }
                    },
                    "image": {
                      "type": "file",
                      "label": "صورة الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "صورة الإثبات مطلوب"
                      }
                    }
                  },
                  "messages": {
                    "required": "مشاركة في مؤتمر مطلوب"
                  }
                },
                "isInternationalArtsExhibition": {
                  "type": "object",
                  "label": "معرض فني دولي",
                  "fields": {
                    "active": {
                      "type": "boolean",
                      "label": "مفعّل",
                      "hint": "فعّل الخيار إذا كان ينطبق عليك.",
                      "messages": {
                        "required": "مفعّل مطلوب"
                      }
                    },
                    "count": {
                      "type": "number",
                      "label": "العدد",
                      "min": 0,
                      "integer": true,
                      "hint": "أدخل عددًا صحيحًا غير سالب.",
                      "messages": {
                        "required": "العدد مطلوب",
                        "min": "العدد أقل من الحد الأدنى المسموح (0)",
                        "type": "العدد يجب أن يكون رقماً",
                        "integer": "العدد يجب أن يكون رقماً صحيحاً بدون كسور"
                      }
                    },
                    "pdf": {
                      "type": "file",
                      "label": "ملف الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "ملف الإثبات مطلوب"
                      }
                    },
                    "image": {
                      "type": "file",
                      "label": "صورة الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "صورة الإثبات مطلوب"
                      }
                    }
                  },
                  "messages": {
                    "required": "معرض فني دولي مطلوب"
                  }
                },
                "isLocalArtsExhibition": {
                  "type": "object",
                  "label": "معرض فني محلي",
                  "fields": {
                    "active": {
                      "type": "boolean",
                      "label": "مفعّل",
                      "hint": "فعّل الخيار إذا كان ينطبق عليك.",
                      "messages": {
                        "required": "مفعّل مطلوب"
                      }
                    },
                    "count": {
                      "type": "number",
                      "label": "العدد",
                      "min": 0,
                      "integer": true,
                      "hint": "أدخل عددًا صحيحًا غير سالب.",
                      "messages": {
                        "required": "العدد مطلوب",
                        "min": "العدد أقل من الحد الأدنى المسموح (0)",
                        "type": "العدد يجب أن يكون رقماً",
                        "integer": "العدد يجب أن يكون رقماً صحيحاً بدون كسور"
                      }
                    },
                    "pdf": {
                      "type": "file",
                      "label": "ملف الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "ملف الإثبات مطلوب"
                      }
                    },
                    "image": {
                      "type": "file",
                      "label": "صورة الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "صورة الإثبات مطلوب"
                      }
                    }
                  },
                  "messages": {
                    "required": "معرض فني محلي مطلوب"
                  }
                }
              },
              "messages": {
                "required": "المشاركة في المؤتمرات مطلوبة"
              }
            },
            "thesisSupervision": {
              "type": "object",
              "label": "الإشراف على الرسائل العلمية",
              "fields": {
                "isSupervised": {
                  "type": "object",
                  "label": "الإشراف على رسائل علمية",
                  "fields": {
                    "active": {
                      "type": "boolean",
                      "label": "مفعّل",
                      "hint": "فعّل الخيار إذا كان ينطبق عليك.",
                      "messages": {
                        "required": "مفعّل مطلوب"
                      }
                    },
                    "count": {
                      "type": "number",
                      "label": "العدد",
                      "min": 0,
                      "integer": true,
                      "hint": "أدخل عددًا صحيحًا غير سالب.",
                      "messages": {
                        "required": "العدد مطلوب",
                        "min": "العدد أقل من الحد الأدنى المسموح (0)",
                        "type": "العدد يجب أن يكون رقماً",
                        "integer": "العدد يجب أن يكون رقماً صحيحاً بدون كسور"
                      }
                    },
                    "pdf": {
                      "type": "file",
                      "label": "ملف الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "ملف الإثبات مطلوب"
                      }
                    },
                    "image": {
                      "type": "file",
                      "label": "صورة الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "صورة الإثبات مطلوب"
                      }
                    }
                  },
                  "messages": {
                    "required": "الإشراف على رسائل علمية مطلوب"
                  }
                }
              },
              "messages": {
                "required": "الإشراف على الرسائل العلمية مطلوبة"
              }
            },
            "publishedWorks": {
              "type": "array",
              "label": "المؤلفات العلمية",
              "maxItems": 100,
              "hint": "أضف المؤلفات العلمية، وبحد أقصى 100 مؤلف.",
              "fields": {
                "scope": {
                  "type": "enum",
                  "label": "نوع النشر",
                  "allowedValues": [
                    "international",
                    "local",
                    "chapter",
                    "review"
                  ],
                  "hint": "اختر نوع النشر من: international، local، chapter، review.",
                  "messages": {
                    "required": "نوع النشر مطلوب",
                    "allowedValues": "نوع النشر غير صالح، القيم المسموحة: international، local، chapter، review"
                  }
                },
                "link": {
                  "type": "text",
                  "format": "url",
                  "pattern": "httpUrl",
                  "label": "الرابط",
                  "maxLength": 2048,
                  "hint": "أدخل رابطًا كاملًا يبدأ بـ http:// أو https://.",
                  "messages": {
                    "required": "الرابط مطلوب",
                    "maxLength": "الرابط طويل جداً: الحد الأقصى 2048 حرف",
                    "type": "الرابط يجب أن يكون نصاً",
                    "pattern": "الرابط غير صالح — رابط كامل يبدأ بـ http:// أو https:// (مثال: https://example.com)",
                    "format": "الرابط غير صالح، يجب أن يكون رابطاً كاملاً يبدأ بـ http:// أو https://"
                  }
                },
                "publishingHousesName": {
                  "type": "text",
                  "label": "اسم دار النشر",
                  "maxLength": 255,
                  "hint": "اكتب اسم دار النشر (حتى 255 حرفًا).",
                  "messages": {
                    "required": "اسم دار النشر مطلوب",
                    "maxLength": "اسم دار النشر طويل جداً: الحد الأقصى 255 حرف",
                    "type": "اسم دار النشر يجب أن يكون نصاً"
                  }
                },
                "publisherName": {
                  "type": "text",
                  "label": "اسم الناشر",
                  "maxLength": 255,
                  "hint": "اكتب اسم الناشر (حتى 255 حرفًا).",
                  "messages": {
                    "required": "اسم الناشر مطلوب",
                    "maxLength": "اسم الناشر طويل جداً: الحد الأقصى 255 حرف",
                    "type": "اسم الناشر يجب أن يكون نصاً"
                  }
                },
                "publishYear": {
                  "type": "number",
                  "label": "سنة النشر",
                  "min": 1900,
                  "max": 2100,
                  "integer": true,
                  "hint": "أدخل سنة النشر بين 1900 و2100.",
                  "messages": {
                    "required": "سنة النشر مطلوب",
                    "min": "سنة النشر أقل من الحد الأدنى المسموح (1900)",
                    "max": "سنة النشر أكبر من الحد الأقصى المسموح (2100)",
                    "type": "سنة النشر يجب أن يكون رقماً",
                    "integer": "سنة النشر يجب أن يكون رقماً صحيحاً بدون كسور"
                  }
                },
                "pdf": {
                  "type": "file",
                  "label": "ملف الإثبات",
                  "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                  "messages": {
                    "required": "ملف الإثبات مطلوب"
                  }
                },
                "image": {
                  "type": "file",
                  "label": "صورة الإثبات",
                  "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                  "messages": {
                    "required": "صورة الإثبات مطلوب"
                  }
                }
              },
              "messages": {
                "required": "المؤلفات العلمية مطلوبة",
                "maxItems": "المؤلفات العلمية يجب ألا تتجاوز 100 عنصر"
              }
            },
            "reviewActivities": {
              "type": "object",
              "label": "أنشطة التحكيم",
              "fields": {
                "isInternational": {
                  "type": "object",
                  "label": "تحكيم مجلات دولية",
                  "fields": {
                    "active": {
                      "type": "boolean",
                      "label": "مفعّل",
                      "hint": "فعّل الخيار إذا كان ينطبق عليك.",
                      "messages": {
                        "required": "مفعّل مطلوب"
                      }
                    },
                    "count": {
                      "type": "number",
                      "label": "العدد",
                      "min": 0,
                      "integer": true,
                      "hint": "أدخل عددًا صحيحًا غير سالب.",
                      "messages": {
                        "required": "العدد مطلوب",
                        "min": "العدد أقل من الحد الأدنى المسموح (0)",
                        "type": "العدد يجب أن يكون رقماً",
                        "integer": "العدد يجب أن يكون رقماً صحيحاً بدون كسور"
                      }
                    },
                    "pdf": {
                      "type": "file",
                      "label": "ملف الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "ملف الإثبات مطلوب"
                      }
                    },
                    "image": {
                      "type": "file",
                      "label": "صورة الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "صورة الإثبات مطلوب"
                      }
                    }
                  },
                  "messages": {
                    "required": "تحكيم مجلات دولية مطلوب"
                  }
                },
                "isThesis": {
                  "type": "object",
                  "label": "تحكيم رسائل علمية",
                  "fields": {
                    "active": {
                      "type": "boolean",
                      "label": "مفعّل",
                      "hint": "فعّل الخيار إذا كان ينطبق عليك.",
                      "messages": {
                        "required": "مفعّل مطلوب"
                      }
                    },
                    "count": {
                      "type": "number",
                      "label": "العدد",
                      "min": 0,
                      "integer": true,
                      "hint": "أدخل عددًا صحيحًا غير سالب.",
                      "messages": {
                        "required": "العدد مطلوب",
                        "min": "العدد أقل من الحد الأدنى المسموح (0)",
                        "type": "العدد يجب أن يكون رقماً",
                        "integer": "العدد يجب أن يكون رقماً صحيحاً بدون كسور"
                      }
                    },
                    "pdf": {
                      "type": "file",
                      "label": "ملف الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "ملف الإثبات مطلوب"
                      }
                    },
                    "image": {
                      "type": "file",
                      "label": "صورة الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "صورة الإثبات مطلوب"
                      }
                    }
                  },
                  "messages": {
                    "required": "تحكيم رسائل علمية مطلوب"
                  }
                },
                "isBook": {
                  "type": "object",
                  "label": "تحكيم كتب",
                  "fields": {
                    "active": {
                      "type": "boolean",
                      "label": "مفعّل",
                      "hint": "فعّل الخيار إذا كان ينطبق عليك.",
                      "messages": {
                        "required": "مفعّل مطلوب"
                      }
                    },
                    "count": {
                      "type": "number",
                      "label": "العدد",
                      "min": 0,
                      "integer": true,
                      "hint": "أدخل عددًا صحيحًا غير سالب.",
                      "messages": {
                        "required": "العدد مطلوب",
                        "min": "العدد أقل من الحد الأدنى المسموح (0)",
                        "type": "العدد يجب أن يكون رقماً",
                        "integer": "العدد يجب أن يكون رقماً صحيحاً بدون كسور"
                      }
                    },
                    "pdf": {
                      "type": "file",
                      "label": "ملف الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "ملف الإثبات مطلوب"
                      }
                    },
                    "image": {
                      "type": "file",
                      "label": "صورة الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "صورة الإثبات مطلوب"
                      }
                    }
                  },
                  "messages": {
                    "required": "تحكيم كتب مطلوب"
                  }
                }
              },
              "messages": {
                "required": "أنشطة التحكيم مطلوبة"
              }
            },
            "fundedResearch": {
              "type": "object",
              "label": "البحث الممول",
              "fields": {
                "isMain": {
                  "type": "object",
                  "label": "باحث رئيسي في بحث ممول",
                  "fields": {
                    "active": {
                      "type": "boolean",
                      "label": "مفعّل",
                      "hint": "فعّل الخيار إذا كان ينطبق عليك.",
                      "messages": {
                        "required": "مفعّل مطلوب"
                      }
                    },
                    "count": {
                      "type": "number",
                      "label": "العدد",
                      "min": 0,
                      "integer": true,
                      "hint": "أدخل عددًا صحيحًا غير سالب.",
                      "messages": {
                        "required": "العدد مطلوب",
                        "min": "العدد أقل من الحد الأدنى المسموح (0)",
                        "type": "العدد يجب أن يكون رقماً",
                        "integer": "العدد يجب أن يكون رقماً صحيحاً بدون كسور"
                      }
                    },
                    "pdf": {
                      "type": "file",
                      "label": "ملف الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "ملف الإثبات مطلوب"
                      }
                    },
                    "image": {
                      "type": "file",
                      "label": "صورة الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "صورة الإثبات مطلوب"
                      }
                    }
                  },
                  "messages": {
                    "required": "باحث رئيسي في بحث ممول مطلوب"
                  }
                },
                "isParticipant": {
                  "type": "object",
                  "label": "مشارك في بحث ممول",
                  "fields": {
                    "active": {
                      "type": "boolean",
                      "label": "مفعّل",
                      "hint": "فعّل الخيار إذا كان ينطبق عليك.",
                      "messages": {
                        "required": "مفعّل مطلوب"
                      }
                    },
                    "count": {
                      "type": "number",
                      "label": "العدد",
                      "min": 0,
                      "integer": true,
                      "hint": "أدخل عددًا صحيحًا غير سالب.",
                      "messages": {
                        "required": "العدد مطلوب",
                        "min": "العدد أقل من الحد الأدنى المسموح (0)",
                        "type": "العدد يجب أن يكون رقماً",
                        "integer": "العدد يجب أن يكون رقماً صحيحاً بدون كسور"
                      }
                    },
                    "pdf": {
                      "type": "file",
                      "label": "ملف الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "ملف الإثبات مطلوب"
                      }
                    },
                    "image": {
                      "type": "file",
                      "label": "صورة الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "صورة الإثبات مطلوب"
                      }
                    }
                  },
                  "messages": {
                    "required": "مشارك في بحث ممول مطلوب"
                  }
                },
                "isCenterOrLab": {
                  "type": "object",
                  "label": "عمل في مركز أو معمل بحثي",
                  "fields": {
                    "active": {
                      "type": "boolean",
                      "label": "مفعّل",
                      "hint": "فعّل الخيار إذا كان ينطبق عليك.",
                      "messages": {
                        "required": "مفعّل مطلوب"
                      }
                    },
                    "count": {
                      "type": "number",
                      "label": "العدد",
                      "min": 0,
                      "integer": true,
                      "hint": "أدخل عددًا صحيحًا غير سالب.",
                      "messages": {
                        "required": "العدد مطلوب",
                        "min": "العدد أقل من الحد الأدنى المسموح (0)",
                        "type": "العدد يجب أن يكون رقماً",
                        "integer": "العدد يجب أن يكون رقماً صحيحاً بدون كسور"
                      }
                    },
                    "pdf": {
                      "type": "file",
                      "label": "ملف الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "ملف الإثبات مطلوب"
                      }
                    },
                    "image": {
                      "type": "file",
                      "label": "صورة الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "صورة الإثبات مطلوب"
                      }
                    }
                  },
                  "messages": {
                    "required": "عمل في مركز أو معمل بحثي مطلوب"
                  }
                },
                "isUni": {
                  "type": "object",
                  "label": "بحث ممول من الجامعة",
                  "fields": {
                    "active": {
                      "type": "boolean",
                      "label": "مفعّل",
                      "hint": "فعّل الخيار إذا كان ينطبق عليك.",
                      "messages": {
                        "required": "مفعّل مطلوب"
                      }
                    },
                    "count": {
                      "type": "number",
                      "label": "العدد",
                      "min": 0,
                      "integer": true,
                      "hint": "أدخل عددًا صحيحًا غير سالب.",
                      "messages": {
                        "required": "العدد مطلوب",
                        "min": "العدد أقل من الحد الأدنى المسموح (0)",
                        "type": "العدد يجب أن يكون رقماً",
                        "integer": "العدد يجب أن يكون رقماً صحيحاً بدون كسور"
                      }
                    },
                    "pdf": {
                      "type": "file",
                      "label": "ملف الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "ملف الإثبات مطلوب"
                      }
                    },
                    "image": {
                      "type": "file",
                      "label": "صورة الإثبات",
                      "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                      "messages": {
                        "required": "صورة الإثبات مطلوب"
                      }
                    }
                  },
                  "messages": {
                    "required": "بحث ممول من الجامعة مطلوب"
                  }
                }
              },
              "messages": {
                "required": "البحث الممول مطلوبة"
              }
            },
            "communityActivities": {
              "type": "array",
              "label": "الأنشطة المجتمعية",
              "maxItems": 100,
              "hint": "أضف الأنشطة المجتمعية، وبحد أقصى 100 نشاط. ملف الإثبات اختياري.",
              "fields": {
                "title": {
                  "type": "array",
                  "label": "نوع النشاط",
                  "maxItems": 50,
                  "allowedValues": [
                    "المشاركة في إعداد وتنفيذ البرامج الدراسية",
                    "المشاريع القومية",
                    "برامج ذات مردود مجتمعي",
                    "القوافل",
                    "عضوية لجان علمية بالجامعة أو خارجها",
                    "استشارات وخدمات مجتمعية",
                    "الاشتراك في جمعيات خيرية ومنظمات المجتمع المدني",
                    "مشاركة في أعمال إنشائية",
                    "المشاركة في أعمال الجودة",
                    "مدير وحدة الجودة بالكلية",
                    "رئيس معيار",
                    "عضو بأحد المعايير",
                    "الأنشطة الجامعية",
                    "عضوية لجان ترقيات",
                    "مناصب إدارية",
                  ],
                  "hint": "اكتب اسم النشاط (حتى 255 حرفًا).",
                  "messages": {
                    "required": "نوع النشاط مطلوب",
                    "allowedValues": "نوع النشاط غير صالح، القيم المسموحة: المشاركة في إعداد وتنفيذ البرامج الدراسية، المشاريع القومية، برامج ذات مردود مجتمعي، القوافل، عضوية لجان علمية بالجامعة أو خارجها، استشارات وخدمات مجتمعية، الاشتراك في جمعيات خيرية ومنظمات المجتمع المدني، مشاركة في أعمال إنشائية، المشاركة في أعمال الجودة، مدير وحدة الجودة بالكلية، رئيس معيار، عضو بأحد المعايير، الأنشطة الجامعية، عضوية لجان ترقيات، مناصب إدارية، ",
                    "maxItems": "نوع النشاط يجب ألا تتجاوز 50 عنصر"
                  }
                },
                "administrativePosition": {
                  "type": "enum",
                  "label": "المنصب الإداري",
                  "allowedValues": [
                    "رئيس جامعة",
                    "نائب رئيس جامعة",
                    "مناصب مرموقة خارج الجامعة",
                    "عميد كلية",
                    "وكيل كلية",
                    "رئيس قسم",
                    "مدير برنامج أكاديمي"
                  ],
                  "requiredWhen": {
                    "field": "title",
                    "value": "مناصب إدارية"
                  },
                  "hint": "اختر المنصب الإداري من: رئيس جامعة، نائب رئيس جامعة، مناصب مرموقة خارج الجامعة، عميد كلية، وكيل كلية، رئيس قسم، مدير برنامج أكاديمي.",
                  "messages": {
                    "required": "المنصب الإداري مطلوب",
                    "allowedValues": "المنصب الإداري غير صالح، القيم المسموحة: رئيس جامعة، نائب رئيس جامعة، مناصب مرموقة خارج الجامعة، عميد كلية، وكيل كلية، رئيس قسم، مدير برنامج أكاديمي"
                  }
                },
                "count": {
                  "type": "number",
                  "label": "العدد",
                  "min": 0,
                  "integer": true,
                  "hint": "أدخل عددًا صحيحًا غير سالب.",
                  "messages": {
                    "required": "العدد مطلوب",
                    "min": "العدد أقل من الحد الأدنى المسموح (0)",
                    "type": "العدد يجب أن يكون رقماً",
                    "integer": "العدد يجب أن يكون رقماً صحيحاً بدون كسور"
                  }
                },
                "pdf": {
                  "type": "file",
                  "label": "ملف الإثبات",
                  "alwaysVisible": true,
                  "hint": "الملف المسموح: PDF أو صورة JPG/PNG، وبحجم أقصى 100 ميجابايت.",
                  "messages": {
                    "required": "ملف الإثبات مطلوب"
                  }
                }
              },
              "messages": {
                "required": "الأنشطة المجتمعية مطلوبة",
                "maxItems": "الأنشطة المجتمعية يجب ألا تتجاوز 100 عنصر"
              }
            }
          },
          "messages": {
            "required": "النشاط العلمي مطلوبة"
          }
        }
      }
    },
    "auth": {
      "key": "auth",
      "title": "الحساب وكلمة المرور",
      "fields": {
        "email": {
          "type": "email",
          "required": true,
          "pattern": "universityEmail",
          "label": "البريد الإلكتروني",
          "hint": "أدخل بريدك الجامعي المنتهي بـ svu.edu.eg أو svnu.edu.eg (مثال: name@svu.edu.eg).",
          "messages": {
            "required": "البريد الإلكتروني مطلوب",
            "type": "البريد الإلكتروني يجب أن يكون نصاً",
            "pattern": "البريد الإلكتروني غير صالح — بريد جامعي ينتهي بـ svu.edu.eg أو svnu.edu.eg (مثال: name@svu.edu.eg)"
          }
        },
        "password": {
          "type": "password",
          "required": true,
          "minLength": 6,
          "maxLength": 72,
          "label": "كلمة المرور",
          "hint": "كلمة المرور 6 أحرف على الأقل، وممنوعة المسافات فقط (مثال: J3za@2026).",
          "messages": {
            "required": "كلمة المرور مطلوبة",
            "minLength": "كلمة المرور قصير جداً: الحد الأدنى 6 حرف",
            "maxLength": "كلمة المرور طويل جداً: الحد الأقصى 72 حرف",
            "type": "كلمة المرور يجب أن يكون نصاً"
          }
        },
        "newPassword": {
          "type": "password",
          "required": true,
          "minLength": 6,
          "maxLength": 72,
          "label": "كلمة المرور الجديدة",
          "hint": "كلمة المرور الجديدة 6 أحرف على الأقل، وممنوعة المسافات فقط (مثال: J3za@2026).",
          "messages": {
            "required": "كلمة المرور الجديدة مطلوبة",
            "minLength": "كلمة المرور الجديدة قصير جداً: الحد الأدنى 6 حرف",
            "maxLength": "كلمة المرور الجديدة طويل جداً: الحد الأقصى 72 حرف",
            "type": "كلمة المرور الجديدة يجب أن يكون نصاً"
          }
        },
        "confirmPassword": {
          "type": "password",
          "required": true,
          "rule": "passwordMatch",
          "label": "تأكيد كلمة المرور",
          "hint": "اكتب نفس كلمة المرور مرة أخرى بالضبط.",
          "messages": {
            "required": "تأكيد كلمة المرور مطلوبة",
            "type": "تأكيد كلمة المرور يجب أن يكون نصاً",
            "passwordMatch": "كلمة المرور وتأكيدها غير متطابقين"
          }
        },
        "otp": {
          "type": "text",
          "required": true,
          "pattern": "otp",
          "label": "رمز التحقق",
          "hint": "الرمز 123456 — 6 أرقام إنجليزية فقط.",
          "messages": {
            "required": "رمز التحقق مطلوب",
            "type": "رمز التحقق يجب أن يكون نصاً",
            "pattern": "رمز التحقق غير صالح — رمز تحقق من 6 أرقام (مثال: 123456)"
          }
        },
        "userId": {
          "type": "objectId",
          "required": true,
          "pattern": "objectId",
          "label": "معرّف المستخدم",
          "hint": "المعرّف يرسله النظام تلقائيًا، ولا يجوز تعديله يدويًا.",
          "messages": {
            "required": "معرّف المستخدم مطلوب",
            "pattern": "معرّف المستخدم غير صالح — معرّف من 24 خانة (أرقام وحروف a-f) (مثال: 66a1b2c3d4e5f60718293a4b)"
          }
        },
        "fullName": {
          "type": "text",
          "required": true,
          "maxLength": 150,
          "label": "الاسم الكامل",
          "hint": "اكتب اسمك الكامل كما هو في البطاقة (حتى 150 حرف، مثال: أحمد محمد علي حسن).",
          "messages": {
            "required": "الاسم الكامل مطلوب",
            "maxLength": "الاسم الكامل طويل جداً: الحد الأقصى 150 حرف",
            "type": "الاسم الكامل يجب أن يكون نصاً"
          }
        },
        "phoneNumber": {
          "type": "text",
          "required": true,
          "pattern": "phone",
          "label": "رقم الهاتف",
          "hint": "رقم الهاتف 11 رقم إنجليزي يبدأ بـ 010 أو 011 أو 012 أو 015 (مثال: 01012345678).",
          "messages": {
            "required": "رقم الهاتف مطلوب",
            "type": "رقم الهاتف يجب أن يكون نصاً",
            "pattern": "رقم الهاتف غير صالح — رقم هاتف مصري من 11 رقم يبدأ بـ 010 أو 011 أو 012 أو 015 (مثال: 01012345678)"
          }
        },
        "NID": {
          "type": "text",
          "required": true,
          "pattern": "nid",
          "label": "الرقم القومي",
          "hint": "الرقم القومي 14 رقمًا إنجليزيًا فقط (مثال: 29801011234567).",
          "messages": {
            "required": "الرقم القومي مطلوب",
            "type": "الرقم القومي يجب أن يكون نصاً",
            "pattern": "الرقم القومي غير صالح — رقم قومي من 14 رقم إنجليزي (مثال: 29801011234567)"
          }
        },
        "scientificDegree": {
          "type": "enum",
          "required": true,
          "allowedValues": [
            "معيد",
            "مدرس مساعد",
            "مدرس",
            "استاذ مساعد",
            "استاذ"
          ],
          "label": "الدرجة العلمية",
          "hint": "اختر الدرجة العلمية من: معيد، مدرس مساعد، مدرس، استاذ مساعد، استاذ.",
          "messages": {
            "required": "الدرجة العلمية مطلوبة",
            "allowedValues": "الدرجة العلمية غير صالح، القيم المسموحة: معيد، مدرس مساعد، مدرس، استاذ مساعد، استاذ"
          }
        },
        "university": {
          "type": "objectId",
          "required": true,
          "pattern": "objectId",
          "label": "الجامعة",
          "hint": "اختر الجامعة من القائمة.",
          "messages": {
            "required": "الجامعة مطلوب",
            "pattern": "الجامعة غير صالح — معرّف من 24 خانة (أرقام وحروف a-f) (مثال: 66a1b2c3d4e5f60718293a4b)"
          }
        },
        "college": {
          "type": "objectId",
          "required": true,
          "pattern": "objectId",
          "label": "الكلية",
          "hint": "اختر الكلية من القائمة (بعد اختيار الجامعة).",
          "messages": {
            "required": "الكلية مطلوب",
            "pattern": "الكلية غير صالح — معرّف من 24 خانة (أرقام وحروف a-f) (مثال: 66a1b2c3d4e5f60718293a4b)"
          }
        },
        "department": {
          "type": "objectId",
          "required": true,
          "pattern": "objectId",
          "label": "القسم",
          "hint": "اختر القسم من القائمة (بعد اختيار الكلية).",
          "messages": {
            "required": "القسم مطلوب",
            "pattern": "القسم غير صالح — معرّف من 24 خانة (أرقام وحروف a-f) (مثال: 66a1b2c3d4e5f60718293a4b)"
          }
        },
        "role": {
          "type": "enum",
          "required": true,
          "allowedValues": [
            "applicant",
            "judge",
            "admin",
            "supervisor"
          ],
          "label": "الدور",
          "hint": "اختر الدور من: applicant، judge، admin، supervisor.",
          "messages": {
            "required": "الدور مطلوب",
            "allowedValues": "الدور غير صالح، القيم المسموحة: applicant، judge، admin، supervisor"
          }
        }
      }
    },
    "profile": {
      "key": "profile",
      "title": "الملف الشخصي",
      "fields": {
        "fullName": {
          "type": "text",
          "required": true,
          "maxLength": 150,
          "label": "الاسم الكامل",
          "hint": "اكتب اسمك الكامل كما هو في البطاقة (حتى 150 حرف، مثال: أحمد محمد علي حسن).",
          "messages": {
            "required": "الاسم الكامل مطلوب",
            "maxLength": "الاسم الكامل طويل جداً: الحد الأقصى 150 حرف",
            "type": "الاسم الكامل يجب أن يكون نصاً"
          }
        },
        "email": {
          "type": "email",
          "required": true,
          "pattern": "universityEmail",
          "label": "البريد الإلكتروني",
          "hint": "أدخل بريدك الجامعي المنتهي بـ svu.edu.eg أو svnu.edu.eg (مثال: name@svu.edu.eg).",
          "messages": {
            "required": "البريد الإلكتروني مطلوب",
            "type": "البريد الإلكتروني يجب أن يكون نصاً",
            "pattern": "البريد الإلكتروني غير صالح — بريد جامعي ينتهي بـ svu.edu.eg أو svnu.edu.eg (مثال: name@svu.edu.eg)"
          }
        },
        "phoneNumber": {
          "type": "text",
          "required": true,
          "pattern": "phone",
          "label": "رقم الهاتف",
          "hint": "رقم الهاتف 11 رقم إنجليزي يبدأ بـ 010 أو 011 أو 012 أو 015 (مثال: 01012345678).",
          "messages": {
            "required": "رقم الهاتف مطلوب",
            "type": "رقم الهاتف يجب أن يكون نصاً",
            "pattern": "رقم الهاتف غير صالح — رقم هاتف مصري من 11 رقم يبدأ بـ 010 أو 011 أو 012 أو 015 (مثال: 01012345678)"
          }
        },
        "NID": {
          "type": "text",
          "required": true,
          "pattern": "nid",
          "label": "الرقم القومي",
          "hint": "الرقم القومي 14 رقمًا إنجليزيًا فقط (مثال: 29801011234567).",
          "messages": {
            "required": "الرقم القومي مطلوب",
            "type": "الرقم القومي يجب أن يكون نصاً",
            "pattern": "الرقم القومي غير صالح — رقم قومي من 14 رقم إنجليزي (مثال: 29801011234567)"
          }
        },
        "scientificDegree": {
          "type": "enum",
          "required": true,
          "allowedValues": [
            "معيد",
            "مدرس مساعد",
            "مدرس",
            "استاذ مساعد",
            "استاذ"
          ],
          "label": "الدرجة العلمية",
          "hint": "اختر الدرجة العلمية من: معيد، مدرس مساعد، مدرس، استاذ مساعد، استاذ.",
          "messages": {
            "required": "الدرجة العلمية مطلوبة",
            "allowedValues": "الدرجة العلمية غير صالح، القيم المسموحة: معيد، مدرس مساعد، مدرس، استاذ مساعد، استاذ"
          }
        },
        "university": {
          "type": "objectId",
          "required": true,
          "pattern": "objectId",
          "label": "الجامعة",
          "hint": "اختر الجامعة من القائمة.",
          "messages": {
            "required": "الجامعة مطلوب",
            "pattern": "الجامعة غير صالح — معرّف من 24 خانة (أرقام وحروف a-f) (مثال: 66a1b2c3d4e5f60718293a4b)"
          }
        },
        "college": {
          "type": "objectId",
          "required": true,
          "pattern": "objectId",
          "label": "الكلية",
          "hint": "اختر الكلية من القائمة (بعد اختيار الجامعة).",
          "messages": {
            "required": "الكلية مطلوب",
            "pattern": "الكلية غير صالح — معرّف من 24 خانة (أرقام وحروف a-f) (مثال: 66a1b2c3d4e5f60718293a4b)"
          }
        },
        "department": {
          "type": "objectId",
          "required": true,
          "pattern": "objectId",
          "label": "القسم",
          "hint": "اختر القسم من القائمة (بعد اختيار الكلية).",
          "messages": {
            "required": "القسم مطلوب",
            "pattern": "القسم غير صالح — معرّف من 24 خانة (أرقام وحروف a-f) (مثال: 66a1b2c3d4e5f60718293a4b)"
          }
        },
        "password": {
          "type": "password",
          "required": false,
          "minLength": 6,
          "maxLength": 72,
          "label": "كلمة المرور",
          "hint": "كلمة المرور 6 أحرف على الأقل، وممنوعة المسافات فقط (مثال: J3za@2026).",
          "messages": {
            "required": "كلمة المرور مطلوبة",
            "minLength": "كلمة المرور قصير جداً: الحد الأدنى 6 حرف",
            "maxLength": "كلمة المرور طويل جداً: الحد الأقصى 72 حرف",
            "type": "كلمة المرور يجب أن يكون نصاً"
          }
        },
        "confirmPassword": {
          "type": "password",
          "required": false,
          "rule": "passwordMatch",
          "label": "تأكيد كلمة المرور",
          "hint": "اكتب نفس كلمة المرور مرة أخرى بالضبط.",
          "messages": {
            "required": "تأكيد كلمة المرور مطلوبة",
            "type": "تأكيد كلمة المرور يجب أن يكون نصاً",
            "passwordMatch": "كلمة المرور وتأكيدها غير متطابقين"
          }
        }
      }
    },
    "usersManagement": {
      "key": "usersManagement",
      "title": "إدارة المستخدمين",
      "fields": {
        "email": {
          "type": "email",
          "required": true,
          "pattern": "universityEmail",
          "label": "البريد الإلكتروني",
          "hint": "أدخل بريدك الجامعي المنتهي بـ svu.edu.eg أو svnu.edu.eg (مثال: name@svu.edu.eg).",
          "messages": {
            "required": "البريد الإلكتروني مطلوب",
            "type": "البريد الإلكتروني يجب أن يكون نصاً",
            "pattern": "البريد الإلكتروني غير صالح — بريد جامعي ينتهي بـ svu.edu.eg أو svnu.edu.eg (مثال: name@svu.edu.eg)"
          }
        },
        "password": {
          "type": "password",
          "required": true,
          "minLength": 6,
          "maxLength": 72,
          "label": "كلمة المرور",
          "hint": "كلمة المرور 6 أحرف على الأقل، وممنوعة المسافات فقط (مثال: J3za@2026).",
          "messages": {
            "required": "كلمة المرور مطلوبة",
            "minLength": "كلمة المرور قصير جداً: الحد الأدنى 6 حرف",
            "maxLength": "كلمة المرور طويل جداً: الحد الأقصى 72 حرف",
            "type": "كلمة المرور يجب أن يكون نصاً"
          }
        },
        "fullName": {
          "type": "text",
          "required": true,
          "maxLength": 150,
          "label": "الاسم الكامل",
          "hint": "اكتب اسمك الكامل كما هو في البطاقة (حتى 150 حرف، مثال: أحمد محمد علي حسن).",
          "messages": {
            "required": "الاسم الكامل مطلوب",
            "maxLength": "الاسم الكامل طويل جداً: الحد الأقصى 150 حرف",
            "type": "الاسم الكامل يجب أن يكون نصاً"
          }
        },
        "phoneNumber": {
          "type": "text",
          "required": true,
          "pattern": "phone",
          "label": "رقم الهاتف",
          "hint": "رقم الهاتف 11 رقم إنجليزي يبدأ بـ 010 أو 011 أو 012 أو 015 (مثال: 01012345678).",
          "messages": {
            "required": "رقم الهاتف مطلوب",
            "type": "رقم الهاتف يجب أن يكون نصاً",
            "pattern": "رقم الهاتف غير صالح — رقم هاتف مصري من 11 رقم يبدأ بـ 010 أو 011 أو 012 أو 015 (مثال: 01012345678)"
          }
        },
        "NID": {
          "type": "text",
          "required": true,
          "pattern": "nid",
          "label": "الرقم القومي",
          "hint": "الرقم القومي 14 رقمًا إنجليزيًا فقط (مثال: 29801011234567).",
          "messages": {
            "required": "الرقم القومي مطلوب",
            "type": "الرقم القومي يجب أن يكون نصاً",
            "pattern": "الرقم القومي غير صالح — رقم قومي من 14 رقم إنجليزي (مثال: 29801011234567)"
          }
        },
        "scientificDegree": {
          "type": "enum",
          "required": true,
          "allowedValues": [
            "معيد",
            "مدرس مساعد",
            "مدرس",
            "استاذ مساعد",
            "استاذ"
          ],
          "label": "الدرجة العلمية",
          "hint": "اختر الدرجة العلمية من: معيد، مدرس مساعد، مدرس، استاذ مساعد، استاذ.",
          "messages": {
            "required": "الدرجة العلمية مطلوبة",
            "allowedValues": "الدرجة العلمية غير صالح، القيم المسموحة: معيد، مدرس مساعد، مدرس، استاذ مساعد، استاذ"
          }
        },
        "university": {
          "type": "objectId",
          "required": true,
          "pattern": "objectId",
          "label": "الجامعة",
          "hint": "اختر الجامعة من القائمة.",
          "messages": {
            "required": "الجامعة مطلوب",
            "pattern": "الجامعة غير صالح — معرّف من 24 خانة (أرقام وحروف a-f) (مثال: 66a1b2c3d4e5f60718293a4b)"
          }
        },
        "college": {
          "type": "objectId",
          "required": true,
          "pattern": "objectId",
          "label": "الكلية",
          "hint": "اختر الكلية من القائمة (بعد اختيار الجامعة).",
          "messages": {
            "required": "الكلية مطلوب",
            "pattern": "الكلية غير صالح — معرّف من 24 خانة (أرقام وحروف a-f) (مثال: 66a1b2c3d4e5f60718293a4b)"
          }
        },
        "department": {
          "type": "objectId",
          "required": true,
          "pattern": "objectId",
          "label": "القسم",
          "hint": "اختر القسم من القائمة (بعد اختيار الكلية).",
          "messages": {
            "required": "القسم مطلوب",
            "pattern": "القسم غير صالح — معرّف من 24 خانة (أرقام وحروف a-f) (مثال: 66a1b2c3d4e5f60718293a4b)"
          }
        },
        "role": {
          "type": "enum",
          "required": true,
          "allowedValues": [
            "applicant",
            "judge",
            "admin",
            "supervisor"
          ],
          "label": "الدور",
          "hint": "اختر الدور من: applicant، judge، admin، supervisor.",
          "messages": {
            "required": "الدور مطلوب",
            "allowedValues": "الدور غير صالح، القيم المسموحة: applicant، judge، admin، supervisor"
          }
        }
      }
    },
    "awardManagement": {
      "key": "awardManagement",
      "title": "إدارة الجوائز",
      "fields": {
        "awardTitle": {
          "type": "text",
          "required": true,
          "minLength": 3,
          "maxLength": 200,
          "label": "عنوان الجائزة",
          "hint": "اكتب اسم الجائزة (3 أحرف على الأقل، مثال: جائزة النشر العلمي 2026).",
          "messages": {
            "required": "عنوان الجائزة مطلوب",
            "minLength": "عنوان الجائزة قصير جداً: الحد الأدنى 3 حرف",
            "maxLength": "عنوان الجائزة طويل جداً: الحد الأقصى 200 حرف",
            "type": "عنوان الجائزة يجب أن يكون نصاً"
          }
        },
        "description": {
          "type": "text",
          "required": true,
          "minLength": 10,
          "maxLength": 2000,
          "label": "وصف الجائزة",
          "hint": "اكتب وصف الجائزة (10 أحرف على الأقل، مثال: جائزة تشجيعية للباحثين في علوم الحاسوب).",
          "messages": {
            "required": "وصف الجائزة مطلوب",
            "minLength": "وصف الجائزة قصير جداً: الحد الأدنى 10 حرف",
            "maxLength": "وصف الجائزة طويل جداً: الحد الأقصى 2000 حرف",
            "type": "وصف الجائزة يجب أن يكون نصاً"
          }
        },
        "prize": {
          "type": "objectId",
          "required": true,
          "pattern": "objectId",
          "label": "نوع الجائزة",
          "hint": "اختر نوع الجائزة من: جائزة الجامعة التقديرية، جائزة الجامعة التشجيعية، جائزة الجامعة للتفوق، جائزة مساهمة تكليف النشر العلمى.",
          "messages": {
            "required": "نوع الجائزة مطلوب",
            "pattern": "نوع الجائزة غير صالح — معرّف من 24 خانة (أرقام وحروف a-f) (مثال: 66a1b2c3d4e5f60718293a4b)"
          }
        },
        "category": {
          "type": "objectId",
          "pattern": "objectId",
          "label": "الفئة",
          "hint": "اختر الفئة المناسبة (إلزامية لكل الجوائز ما عدا «جائزة مساهمة تكليف النشر العلمي»).",
          "messages": {
            "required": "الفئة مطلوبة",
            "pattern": "الفئة غير صالح — معرّف من 24 خانة (أرقام وحروف a-f) (مثال: 66a1b2c3d4e5f60718293a4b)"
          }
        },
        "startDate": {
          "type": "date",
          "required": true,
          "format": "YYYY-MM-DD",
          "pattern": "isoDate",
          "label": "تاريخ البداية",
          "hint": "صيغة التاريخ YYYY-MM-DD (مثال: 2026-09-30).",
          "messages": {
            "required": "تاريخ البداية مطلوب",
            "pattern": "تاريخ البداية غير صالح — تاريخ بصيغة YYYY-MM-DD (مثال: 2026-09-30)",
            "format": "تاريخ البداية غير صالح، الصيغة المطلوبة YYYY-MM-DD (مثال: 2026-09-30)"
          }
        },
        "endDate": {
          "type": "date",
          "required": true,
          "format": "YYYY-MM-DD",
          "pattern": "isoDate",
          "label": "تاريخ النهاية",
          "hint": "يجب أن يكون بعد تاريخ البداية. الصيغة YYYY-MM-DD (مثال: 2026-12-31).",
          "messages": {
            "required": "تاريخ النهاية مطلوب",
            "pattern": "تاريخ النهاية غير صالح — تاريخ بصيغة YYYY-MM-DD (مثال: 2026-09-30)",
            "format": "تاريخ النهاية غير صالح، الصيغة المطلوبة YYYY-MM-DD (مثال: 2026-09-30)"
          }
        },
        "awardStatus": {
          "type": "enum",
          "required": true,
          "allowedValues": [
            "draft",
            "open",
            "closed",
            "grievance",
            "finished"
          ],
          "label": "حالة الجائزة",
          "hint": "اختر حالة الجائزة من: draft، open، closed، grievance، finished.",
          "messages": {
            "required": "حالة الجائزة مطلوب",
            "allowedValues": "حالة الجائزة غير صالح، القيم المسموحة: draft، open، closed، grievance، finished"
          }
        }
      }
    },
    "categoryManagement": {
      "key": "categoryManagement",
      "title": "إدارة الفئات",
      "fields": {
        "categoryTitle": {
          "type": "enum",
          "required": true,
          "allowedValues": [
            "العلوم الإنسانية والتربوية والتجارية",
            "العلوم والبحث العلمى التطبيقى"
          ],
          "label": "اسم الفئة",
          "hint": "اختر اسم الفئة من: العلوم الإنسانية والتربوية والتجارية، العلوم والبحث العلمى التطبيقى.",
          "messages": {
            "required": "اسم الفئة مطلوب",
            "allowedValues": "اسم الفئة غير صالح، القيم المسموحة: العلوم الإنسانية والتربوية والتجارية، العلوم والبحث العلمى التطبيقى"
          }
        },
        "prize": {
          "type": "objectId",
          "required": true,
          "pattern": "objectId",
          "label": "نوع الجائزة",
          "hint": "اختر نوع الجائزة من: جائزة الجامعة التقديرية، جائزة الجامعة التشجيعية، جائزة الجامعة للتفوق، جائزة مساهمة تكليف النشر العلمى.",
          "messages": {
            "required": "نوع الجائزة مطلوب",
            "pattern": "نوع الجائزة غير صالح — معرّف من 24 خانة (أرقام وحروف a-f) (مثال: 66a1b2c3d4e5f60718293a4b)"
          }
        }
      }
    },
    "prizeManagement": {
      "key": "prizeManagement",
      "title": "إدارة أنواع الجوائز",
      "fields": {
        "prizeTitle": {
          "type": "enum",
          "required": true,
          "allowedValues": [
            "جائزة الجامعة التقديرية",
            "جائزة الجامعة التشجيعية",
            "جائزة الجامعة للتفوق",
            "جائزة مساهمة تكليف النشر العلمى"
          ],
          "label": "اسم الجائزة",
          "hint": "اختر اسم الجائزة من: جائزة الجامعة التقديرية، جائزة الجامعة التشجيعية، جائزة الجامعة للتفوق، جائزة مساهمة تكليف النشر العلمى.",
          "messages": {
            "required": "اسم الجائزة مطلوب",
            "allowedValues": "اسم الجائزة غير صالح، القيم المسموحة: جائزة الجامعة التقديرية، جائزة الجامعة التشجيعية، جائزة الجامعة للتفوق، جائزة مساهمة تكليف النشر العلمى"
          }
        }
      }
    },
    "academicStructure": {
      "key": "academicStructure",
      "title": "الهيكل الأكاديمي",
      "fields": {
        "structureTitle": {
          "type": "text",
          "required": true,
          "maxLength": 200,
          "label": "الاسم",
          "hint": "اكتب الاسم (حتى 200 حرف، مثال: كلية علوم الحاسبات).",
          "messages": {
            "required": "الاسم مطلوب",
            "maxLength": "الاسم طويل جداً: الحد الأقصى 200 حرف",
            "type": "الاسم يجب أن يكون نصاً"
          }
        },
        "university": {
          "type": "objectId",
          "required": true,
          "pattern": "objectId",
          "label": "الجامعة",
          "hint": "اختر الجامعة من القائمة.",
          "messages": {
            "required": "الجامعة مطلوب",
            "pattern": "الجامعة غير صالح — معرّف من 24 خانة (أرقام وحروف a-f) (مثال: 66a1b2c3d4e5f60718293a4b)"
          }
        },
        "college": {
          "type": "objectId",
          "required": true,
          "pattern": "objectId",
          "label": "الكلية",
          "hint": "اختر الكلية من القائمة (بعد اختيار الجامعة).",
          "messages": {
            "required": "الكلية مطلوب",
            "pattern": "الكلية غير صالح — معرّف من 24 خانة (أرقام وحروف a-f) (مثال: 66a1b2c3d4e5f60718293a4b)"
          }
        },
        "department": {
          "type": "objectId",
          "required": true,
          "pattern": "objectId",
          "label": "القسم",
          "hint": "اختر القسم من القائمة (بعد اختيار الكلية).",
          "messages": {
            "required": "القسم مطلوب",
            "pattern": "القسم غير صالح — معرّف من 24 خانة (أرقام وحروف a-f) (مثال: 66a1b2c3d4e5f60718293a4b)"
          }
        }
      }
    },
    "authorManagement": {
      "key": "authorManagement",
      "title": "إدارة المؤلفين",
      "fields": {
        "belongsToQU": {
          "type": "boolean",
          "required": true,
          "label": "المؤلف من جامعة قنا",
          "hint": "إذا كان المؤلف من جامعة قنا اختر «نعم» — سيُطلب الكلية والقسم والرقم القومي.",
          "messages": {
            "required": "المؤلف من جامعة قنا مطلوب"
          }
        },
        "nationalId": {
          "type": "text",
          "pattern": "nid",
          "label": "الرقم القومي",
          "hint": "الرقم القومي 14 رقم إنجليزي (مثال: 29801011234567).",
          "messages": {
            "required": "الرقم القومي مطلوب",
            "type": "الرقم القومي يجب أن يكون نصاً",
            "pattern": "الرقم القومي غير صالح — رقم قومي من 14 رقم إنجليزي (مثال: 29801011234567)"
          }
        },
        "nameAr": {
          "type": "text",
          "required": true,
          "minLength": 3,
          "label": "الاسم بالعربي",
          "hint": "اسم المؤلف بالعربي (3 أحرف على الأقل).",
          "messages": {
            "required": "الاسم بالعربي مطلوب",
            "minLength": "الاسم بالعربي قصير جداً: الحد الأدنى 3 حرف",
            "type": "الاسم بالعربي يجب أن يكون نصاً"
          }
        },
        "nameEn": {
          "type": "text",
          "required": true,
          "minLength": 3,
          "label": "الاسم بالإنجليزي",
          "hint": "اسم المؤلف بالإنجليزي (3 أحرف على الأقل).",
          "messages": {
            "required": "الاسم بالإنجليزي مطلوب",
            "minLength": "الاسم بالإنجليزي قصير جداً: الحد الأدنى 3 حرف",
            "type": "الاسم بالإنجليزي يجب أن يكون نصاً"
          }
        },
        "email": {
          "type": "email",
          "required": true,
          "pattern": "email",
          "label": "البريد الإلكتروني",
          "hint": "بريد المؤلف (مثال: name@svu.edu.eg).",
          "messages": {
            "required": "البريد الإلكتروني مطلوب",
            "type": "البريد الإلكتروني يجب أن يكون نصاً",
            "pattern": "البريد الإلكتروني غير صالح — بريد إلكتروني بصيغة name@domain.tld (مثال: name@example.com)"
          }
        },
        "job": {
          "type": "text",
          "required": true,
          "maxLength": 100,
          "label": "الوظيفة",
          "hint": "الوظيفة الحالية (حتى 100 حرف، مثال: associate professor).",
          "messages": {
            "required": "الوظيفة مطلوب",
            "maxLength": "الوظيفة طويل جداً: الحد الأقصى 100 حرف",
            "type": "الوظيفة يجب أن يكون نصاً"
          }
        },
        "academicDegree": {
          "type": "enum",
          "required": true,
          "allowedValues": [
            "معيد",
            "مدرس مساعد",
            "مدرس",
            "استاذ مساعد",
            "استاذ"
          ],
          "label": "الدرجة العلمية",
          "hint": "اختر الدرجة العلمية من: معيد، مدرس مساعد، مدرس، استاذ مساعد، استاذ.",
          "messages": {
            "required": "الدرجة العلمية مطلوبة",
            "allowedValues": "الدرجة العلمية غير صالح، القيم المسموحة: معيد، مدرس مساعد، مدرس، استاذ مساعد، استاذ"
          }
        },
        "university": {
          "type": "text",
          "maxLength": 150,
          "label": "الجامعة",
          "hint": "اختر الجامعة من القائمة.",
          "messages": {
            "required": "الجامعة مطلوب",
            "maxLength": "الجامعة طويل جداً: الحد الأقصى 150 حرف",
            "type": "الجامعة يجب أن يكون نصاً"
          }
        },
        "college": {
          "type": "text",
          "maxLength": 150,
          "label": "الكلية",
          "hint": "اختر الكلية من القائمة (بعد اختيار الجامعة).",
          "messages": {
            "required": "الكلية مطلوب",
            "maxLength": "الكلية طويل جداً: الحد الأقصى 150 حرف",
            "type": "الكلية يجب أن يكون نصاً"
          }
        },
        "department": {
          "type": "text",
          "maxLength": 150,
          "label": "القسم",
          "hint": "اختر القسم من القائمة (بعد اختيار الكلية).",
          "messages": {
            "required": "القسم مطلوب",
            "maxLength": "القسم طويل جداً: الحد الأقصى 150 حرف",
            "type": "القسم يجب أن يكون نصاً"
          }
        }
      }
    },
    "grievance": {
      "key": "grievance",
      "title": "التظلم",
      "fields": {
        "reason": {
          "type": "text",
          "required": true,
          "minLength": 10,
          "maxLength": 1000,
          "label": "السبب",
          "hint": "اكتب السبب (10 أحرف على الأقل، 1000 حرف كحد أقصى).",
          "messages": {
            "required": "السبب مطلوب",
            "minLength": "السبب قصير جداً: الحد الأدنى 10 حرف",
            "maxLength": "السبب طويل جداً: الحد الأقصى 1000 حرف",
            "type": "السبب يجب أن يكون نصاً"
          }
        }
      }
    },
    "judgeAssignment": {
      "key": "judgeAssignment",
      "title": "تعيين المحكّمين",
      "activeJudgesCount": 3,
      "replacementAllowed": true,
      "fields": {
        "judgeIds": {
          "type": "array",
          "required": true,
          "minItems": 0,
          "maxItems": 3,
          "label": "قائمة المحكّمين",
          "hint": "اختر 3 محكّمين نشطين بالضبط. إذا رغبت في استبدال محكّم موجود، فأزله واختر غيره — وسيدوّن المحكّم القديم في سجل الاستبدالات.",
          "messages": {
            "required": "قائمة المحكّمين مطلوبة",
            "maxItems": "قائمة المحكّمين يجب ألا تتجاوز 3 عناصر",
            "minItems": "قائمة المحكّمين يجب أن تحتوي على 0 عناصر على الأقل",
            "exactCount": "قائمة المحكّمين يجب أن يكون 3 بالضبط"
          }
        },
        "reason": {
          "type": "text",
          "maxLength": 500,
          "label": "سبب استبدال المحكّم",
          "hint": "اكتب سبب استبدال المحكّم (مثال: اعتذار المحكّم أو طلبه إنهاء عمله).",
          "messages": {
            "required": "سبب استبدال المحكّم مطلوب",
            "maxLength": "سبب استبدال المحكّم طويل جداً: الحد الأقصى 500 حرف",
            "type": "سبب استبدال المحكّم يجب أن يكون نصاً"
          }
        }
      }
    },
    "scientificPublishingJudgeAssignment": {
      "key": "scientificPublishingJudgeAssignment",
      "title": "تعيين محكّم طلب النشر العلمي",
      "activeJudgesCount": 1,
      "replacementAllowed": false,
      "fields": {
        "judgeIds": {
          "type": "array",
          "required": true,
          "minItems": 1,
          "maxItems": 1,
          "label": "قائمة المحكّمين",
          "hint": "عدد المحكّمين المطلوب لطلبات النشر العلمي: محكّم واحد بالضبط.",
          "messages": {
            "required": "قائمة المحكّمين مطلوبة",
            "maxItems": "قائمة المحكّمين يجب ألا تتجاوز عنصر واحد",
            "minItems": "قائمة المحكّمين يجب أن تحتوي على عنصر واحد على الأقل",
            "exactCount": "قائمة المحكّمين يجب أن يكون محكّم واحد بالضبط"
          }
        }
      }
    },
    "applicationReview": {
      "key": "applicationReview",
      "title": "مراجعة الطلب",
      "fields": {
        "status": {
          "type": "enum",
          "required": true,
          "allowedValues": [
            "draft",
            "pending",
            "under_review",
            "evaluated",
            "finished",
            "grievance",
            "grievance_editing"
          ],
          "label": "حالة الطلب",
          "hint": "اختر «مسودة» للحفظ بدون تقديم، أو «معلّق» لتقديم الطلب.",
          "messages": {
            "required": "حالة الطلب مطلوب",
            "allowedValues": "حالة الطلب غير صالح، القيم المسموحة: draft، pending، under_review، evaluated، finished، grievance، grievance_editing"
          }
        },
        "reason": {
          "type": "text",
          "maxLength": 1000,
          "label": "السبب",
          "hint": "اكتب السبب (10 أحرف على الأقل، 1000 حرف كحد أقصى).",
          "messages": {
            "required": "السبب مطلوب",
            "maxLength": "السبب طويل جداً: الحد الأقصى 1000 حرف",
            "type": "السبب يجب أن يكون نصاً"
          }
        },
        "journalStatus": {
          "type": "enum",
          "required": true,
          "allowedValues": [
            "pending",
            "approved",
            "rejected"
          ],
          "label": "حالة البحث",
          "hint": "اختر حالة البحث: pending، approved، rejected.",
          "messages": {
            "required": "حالة البحث مطلوب",
            "allowedValues": "حالة البحث غير صالح، القيم المسموحة: pending، approved، rejected"
          }
        },
        "journalRejectionReason": {
          "type": "text",
          "maxLength": 1000,
          "label": "سبب رفض البحث",
          "hint": "اكتب سبب رفض البحث (إجباري إذا كانت الحالة «rejected»).",
          "messages": {
            "required": "سبب رفض البحث مطلوب",
            "maxLength": "سبب رفض البحث طويل جداً: الحد الأقصى 1000 حرف",
            "type": "سبب رفض البحث يجب أن يكون نصاً"
          }
        }
      }
    },
    "superiorityEvaluation": {
      "key": "superiorityEvaluation",
      "title": "تقييم طلب التفوق",
      "maxTotal": 100,
      "groups": [
        {
          "key": "scipScore",
          "title": "النشر العلمي",
          "maxTotal": 35
        },
        {
          "key": "internationalResearchEvaluationScore",
          "title": "الأبحاث الدولية",
          "maxTotal": 30
        },
        {
          "key": "scientificActivity",
          "title": "النشاط العلمي",
          "maxTotal": 35
        }
      ],
      "fields": {
        "hindexScore": {
          "type": "number",
          "required": true,
          "min": 0,
          "max": 20,
          "integer": true,
          "label": "درجة مؤشر هيرش (H-index)",
          "hint": "نقطة لكل درجة h-index (بحد أقصى 20)",
          "messages": {
            "required": "درجة مؤشر هيرش (H-index) مطلوب",
            "min": "درجة مؤشر هيرش (H-index) أقل من الحد الأدنى المسموح (0)",
            "max": "درجة مؤشر هيرش (H-index) أكبر من الحد الأقصى المسموح (20)",
            "type": "درجة مؤشر هيرش (H-index) يجب أن يكون رقماً",
            "integer": "درجة مؤشر هيرش (H-index) يجب أن يكون رقماً صحيحاً بدون كسور"
          }
        },
        "citationsScore": {
          "type": "number",
          "required": true,
          "min": 0,
          "max": 15,
          "integer": true,
          "label": "درجة الاقتباسات",
          "hint": "نقطة لكل 50 اقتباس كامل (بحد أقصى 15)",
          "messages": {
            "required": "درجة الاقتباسات مطلوب",
            "min": "درجة الاقتباسات أقل من الحد الأدنى المسموح (0)",
            "max": "درجة الاقتباسات أكبر من الحد الأقصى المسموح (15)",
            "type": "درجة الاقتباسات يجب أن يكون رقماً",
            "integer": "درجة الاقتباسات يجب أن يكون رقماً صحيحاً بدون كسور"
          }
        },
        "researchRoleScore": {
          "type": "number",
          "required": true,
          "min": 0,
          "max": 6,
          "integer": true,
          "label": "درجة دور الباحث",
          "hint": "0.5 لكل بحث يكون فيه الباحث المعتمد أول مؤلف أو مراسل (corresponding) (الأبحاث المعتمدة فقط).",
          "messages": {
            "required": "درجة دور الباحث مطلوب",
            "min": "درجة دور الباحث أقل من الحد الأدنى المسموح (0)",
            "max": "درجة دور الباحث أكبر من الحد الأقصى المسموح (6)",
            "type": "درجة دور الباحث يجب أن يكون رقماً",
            "integer": "درجة دور الباحث يجب أن يكون رقماً صحيحاً بدون كسور"
          }
        },
        "quartileScore": {
          "type": "number",
          "required": true,
          "min": 0,
          "max": 24,
          "integer": true,
          "label": "درجة ربع المجلة (Quartile)",
          "hint": "WOS فقط: q1=4، q2=3، q3=2، q4=1، other=0 (الأبحاث المعتمدة فقط)",
          "messages": {
            "required": "درجة ربع المجلة (Quartile) مطلوب",
            "min": "درجة ربع المجلة (Quartile) أقل من الحد الأدنى المسموح (0)",
            "max": "درجة ربع المجلة (Quartile) أكبر من الحد الأقصى المسموح (24)",
            "type": "درجة ربع المجلة (Quartile) يجب أن يكون رقماً",
            "integer": "درجة ربع المجلة (Quartile) يجب أن يكون رقماً صحيحاً بدون كسور"
          }
        },
        "awardsGrantsPatents": {
          "type": "number",
          "required": true,
          "min": 0,
          "max": 6,
          "integer": true,
          "label": "الجوائز والمنح وبراءات الاختراع",
          "hint": "عالمي=2، إقليمي=1، محلي=0.5",
          "messages": {
            "required": "الجوائز والمنح وبراءات الاختراع مطلوبة",
            "min": "الجوائز والمنح وبراءات الاختراع أقل من الحد الأدنى المسموح (0)",
            "max": "الجوائز والمنح وبراءات الاختراع أكبر من الحد الأقصى المسموح (6)",
            "type": "الجوائز والمنح وبراءات الاختراع يجب أن يكون رقماً",
            "integer": "الجوائز والمنح وبراءات الاختراع يجب أن يكون رقماً صحيحاً بدون كسور"
          }
        },
        "scientificBodyMembership": {
          "type": "number",
          "required": true,
          "min": 0,
          "max": 4,
          "integer": true,
          "label": "العضوية في الهيئات العلمية",
          "hint": "مجلس تحرير دولي=1، جمعية متخصصة=1، مجلس تحرير محلي=0.5",
          "messages": {
            "required": "العضوية في الهيئات العلمية مطلوب",
            "min": "العضوية في الهيئات العلمية أقل من الحد الأدنى المسموح (0)",
            "max": "العضوية في الهيئات العلمية أكبر من الحد الأقصى المسموح (4)",
            "type": "العضوية في الهيئات العلمية يجب أن يكون رقماً",
            "integer": "العضوية في الهيئات العلمية يجب أن يكون رقماً صحيحاً بدون كسور"
          }
        },
        "conferenceParticipation": {
          "type": "number",
          "required": true,
          "min": 0,
          "max": 4,
          "integer": true,
          "label": "المشاركة في المؤتمرات",
          "hint": "مؤتمر دولي=1، محلي=0.5، تنظيم/رئيس=0.5",
          "messages": {
            "required": "المشاركة في المؤتمرات مطلوبة",
            "min": "المشاركة في المؤتمرات أقل من الحد الأدنى المسموح (0)",
            "max": "المشاركة في المؤتمرات أكبر من الحد الأقصى المسموح (4)",
            "type": "المشاركة في المؤتمرات يجب أن يكون رقماً",
            "integer": "المشاركة في المؤتمرات يجب أن يكون رقماً صحيحاً بدون كسور"
          }
        },
        "thesisSupervision": {
          "type": "number",
          "required": true,
          "min": 0,
          "max": 4,
          "integer": true,
          "label": "الإشراف على الرسائل",
          "hint": "نقطة لكل 3 رسائل (نقاط كاملة فقط)",
          "messages": {
            "required": "الإشراف على الرسائل مطلوب",
            "min": "الإشراف على الرسائل أقل من الحد الأدنى المسموح (0)",
            "max": "الإشراف على الرسائل أكبر من الحد الأقصى المسموح (4)",
            "type": "الإشراف على الرسائل يجب أن يكون رقماً",
            "integer": "الإشراف على الرسائل يجب أن يكون رقماً صحيحاً بدون كسور"
          }
        },
        "publishedWorks": {
          "type": "number",
          "required": true,
          "min": 0,
          "max": 3,
          "integer": true,
          "label": "المؤلفات العلمية",
          "hint": "دولي=2، محلي=1، فصل كتاب=0.5، مراجعة=0.5",
          "messages": {
            "required": "المؤلفات العلمية مطلوبة",
            "min": "المؤلفات العلمية أقل من الحد الأدنى المسموح (0)",
            "max": "المؤلفات العلمية أكبر من الحد الأقصى المسموح (3)",
            "type": "المؤلفات العلمية يجب أن يكون رقماً",
            "integer": "المؤلفات العلمية يجب أن يكون رقماً صحيحاً بدون كسور"
          }
        },
        "reviewActivities": {
          "type": "number",
          "required": true,
          "min": 0,
          "max": 3,
          "integer": true,
          "label": "أنشطة التحكيم والمراجعة",
          "hint": "0.5 لكل مراجعة (دورية/رسالة/كتاب)",
          "messages": {
            "required": "أنشطة التحكيم والمراجعة مطلوب",
            "min": "أنشطة التحكيم والمراجعة أقل من الحد الأدنى المسموح (0)",
            "max": "أنشطة التحكيم والمراجعة أكبر من الحد الأقصى المسموح (3)",
            "type": "أنشطة التحكيم والمراجعة يجب أن يكون رقماً",
            "integer": "أنشطة التحكيم والمراجعة يجب أن يكون رقماً صحيحاً بدون كسور"
          }
        },
        "fundedResearch": {
          "type": "number",
          "required": true,
          "min": 0,
          "max": 6,
          "integer": true,
          "label": "الأبحاث الممولة",
          "hint": "باحث رئيسي=1، مشارك=0.5، مركز/معمل=2",
          "messages": {
            "required": "الأبحاث الممولة مطلوب",
            "min": "الأبحاث الممولة أقل من الحد الأدنى المسموح (0)",
            "max": "الأبحاث الممولة أكبر من الحد الأقصى المسموح (6)",
            "type": "الأبحاث الممولة يجب أن يكون رقماً",
            "integer": "الأبحاث الممولة يجب أن يكون رقماً صحيحاً بدون كسور"
          }
        },
        "communityActivities": {
          "type": "number",
          "required": true,
          "min": 0,
          "max": 5,
          "integer": true,
          "label": "الأنشطة المجتمعية",
          "hint": "نقطة لكل نشاط",
          "messages": {
            "required": "الأنشطة المجتمعية مطلوبة",
            "min": "الأنشطة المجتمعية أقل من الحد الأدنى المسموح (0)",
            "max": "الأنشطة المجتمعية أكبر من الحد الأقصى المسموح (5)",
            "type": "الأنشطة المجتمعية يجب أن يكون رقماً",
            "integer": "الأنشطة المجتمعية يجب أن يكون رقماً صحيحاً بدون كسور"
          }
        }
      }
    }
  }
} as any;
