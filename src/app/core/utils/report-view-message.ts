import {
  extractBackendMessage,
  getRetryAfterSeconds,
  readErrorStatus,
} from './error-message';
import { getErrorCode } from './error-presentation';

export interface ReportViewNotice {
  title: string;
  message: string;
}

/** التقرير لم يُنشأ بعد — رسالة اعتذار بسيطة توجّه المستخدم لزر «إنشاء التقرير». */
export const REPORT_NOT_CREATED_NOTICE: ReportViewNotice = {
  title: 'التقرير غير مُنشأ بعد',
  message:
    'عذرًا، لم يتم إنشاء تقرير لهذا الطلب بعد. يُرجى الضغط على «إنشاء التقرير» أولًا، وبعد اكتمال إنشائه ستتمكن من عرضه.',
};

const NOT_CREATED_CODES = new Set([
  'EVALUATION_NOT_FOUND',
  'REPORT_NOT_GENERATED',
  'REPORT_NOT_FOUND',
  'REPORT_FILE_NOT_FOUND',
  'FILE_NOT_FOUND',
]);

/**
 * رسالة لطيفة عند فشل «عرض التقرير» — تُعرض كتنبيه (warning) وليس خطأ،
 * وتوضح السبب بلغة بسيطة بدل أي رسالة تقنية.
 */
export const getReportViewNotice = (err: unknown): ReportViewNotice => {
  const status = readErrorStatus(err);
  const code = getErrorCode(err).toUpperCase();

  if (status === 404 || status === 409 || NOT_CREATED_CODES.has(code)) {
    return REPORT_NOT_CREATED_NOTICE;
  }

  if (status === 401) {
    return {
      title: 'انتهت الجلسة',
      message:
        'عذرًا، انتهت جلستك الحالية. يُرجى تسجيل الدخول مرة أخرى، ثم المحاولة من جديد لعرض التقرير.',
    };
  }

  if (status === 403) {
    return {
      title: 'غير متاح حاليًا',
      message:
        'عذرًا، لا يمكنك عرض هذا التقرير في الوقت الحالي لأنه غير متاح لحسابك. إذا كنت تعتقد أن هذا غير صحيح، يُرجى التواصل مع المشرف.',
    };
  }

  if (status === 429) {
    const waitSeconds = getRetryAfterSeconds(err);
    return {
      title: 'محاولات كثيرة',
      message: `عذرًا، تم تنفيذ طلبات كثيرة في وقت قصير.${
        waitSeconds > 0
          ? ` يُرجى الانتظار ${waitSeconds} ثانية ثم إعادة المحاولة لعرض التقرير.`
          : ' يُرجى الانتظار قليلًا ثم إعادة المحاولة لعرض التقرير.'
      }`,
    };
  }

  if (status === 0) {
    return {
      title: 'تعذّر الاتصال',
      message:
        'عذرًا، تعذّر الاتصال بالخادم لعرض التقرير. يُرجى التحقق من اتصالك بالإنترنت ثم إعادة المحاولة.',
    };
  }

  const reason = extractBackendMessage(err).replace(/[.\s]+$/, '');
  return {
    title: 'تعذّر فتح التقرير',
    message: reason
      ? `عذرًا، تعذّر فتح التقرير الآن. ${reason}. يُرجى إعادة المحاولة، وإذا استمرت المشكلة يُرجى التواصل مع مسؤول النظام.`
      : 'عذرًا، تعذّر فتح التقرير الآن. يُرجى إعادة المحاولة، وإذا استمرت المشكلة يُرجى التواصل مع مسؤول النظام.',
  };
};
