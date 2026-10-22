const f = require('../back-end-jaeza-system/utils/applicationFileNaming');

console.log('name with spaces:', f.buildReadableBaseName('ملف المجلة', 'SPA-0001'));

const dirty = ['a/b', 'c\\d', 'e:f', 'g*h', 'i?j', 'k"l', 'm<n', 'o>p', 'q|r'].join('');
console.log('sanitize removes forbidden:', JSON.stringify(f.sanitizeFileBaseName(dirty)));

const { encodeOnce, safeDecode, contentDisposition } = require('../back-end-jaeza-system/utils/files');
console.log('encodeOnce arabic:', encodeOnce('الملف الخاص بـ ملف المجلة.pdf'));
console.log('encodeOnce twice (no double encoding):', encodeOnce(encodeOnce('الملف الخاص بـ ملف المجلة.pdf')));
console.log('safeDecode:', safeDecode('%D8%A7%D9%84%D9%85%D9%84%D9%81'));
console.log('contentDisposition:', contentDisposition('الملف الخاص بـ ملف المجلة.pdf'));
