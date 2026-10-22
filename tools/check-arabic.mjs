// فاحص بسرعة: بيرصد أي حرف غريب (مش عربي/لاتيني/أرقام/رموز معروفة)
// جوه الملفات العربية اللي بنكتبها، عشان نضمن مفيش حروف متكسّرة.
//
// التشغيل: node check-arabic.mjs <file...>
import { readFileSync } from 'node:fs';

const ALLOWED_PUNCT = /[–—‘’“”…«»؛،؟٪ـ]/g;
const ALLOWED_SCRIPT = /[\p{Script=Arabic}\p{Script=Latin}\p{N}\s\p{P}\p{S}\p{M}]/gu;

const badChars = new Map();

for (const file of process.argv.slice(2)) {
  const content = readFileSync(file, 'utf8');
  const stripped = content.replace(ALLOWED_PUNCT, '');
  for (const ch of stripped) {
    if (!ALLOWED_SCRIPT.test(ch)) {
      badChars.set(ch, (badChars.get(ch) || 0) + 1);
    }
    ALLOWED_SCRIPT.lastIndex = 0;
  }
}

if (badChars.size === 0) {
  console.log('OK: مفيش حروف غريبة');
  process.exit(0);
}

for (const [ch, count] of badChars) {
  console.log(
    `حرف غريب: ${JSON.stringify(ch)} U+${ch.codePointAt(0).toString(16).toUpperCase()} (${count} مرة)`
  );
}
process.exit(1);
