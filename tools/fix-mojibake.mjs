// أداة إصلاح: بترجّع الملفات اللي اتكتبت بـ mojibake (UTF-8 اتقرا كـ Windows-1252).
// الاستخدام: node fix-mojibake.mjs <file...> [--dry]
import { readFileSync, writeFileSync } from 'node:fs';

/* خريطة Windows-1252 الخاصة (0x80-0x9F) → البايت الأصلي */
const CP1252_SPECIALS = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85,
  0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a,
  0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92,
  0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97,
  0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c,
  0x017e: 0x9e, 0x0178: 0x9f,
};

const toBytes = (str) => {
  const out = [];
  for (const ch of str) {
    const code = ch.codePointAt(0);
    if (code <= 0xff) {
      out.push(code);
    } else if (CP1252_SPECIALS[code] !== undefined) {
      out.push(CP1252_SPECIALS[code]);
    } else {
      return null; // فيه حرف مش قابل للترميز → الملف مش mojibake
    }
  }
  return Buffer.from(out);
};

const looksMojibake = (str) => /[ØÙŠšŽžŒœ£¢¥]/.test(str);

const dry = process.argv.includes('--dry');

for (const file of process.argv.slice(2).filter((a) => !a.startsWith('--'))) {
  const content = readFileSync(file, 'utf8');
  if (!looksMojibake(content)) {
    console.log(`OK (نضيف): ${file}`);
    continue;
  }
  const bytes = toBytes(content);
  if (!bytes) {
    console.log(`تخطّي (فيه محارف غير قابلة): ${file}`);
    continue;
  }
  const fixed = bytes.toString('utf8');
  if (fixed.includes('�')) {
    console.log(`تخطّي (النتيجة فيها حرف تالف): ${file}`);
    continue;
  }
  if (!dry) writeFileSync(file, fixed, 'utf8');
  console.log(`${dry ? 'Dry-run' : 'اتصلّح'}: ${file}`);
}
