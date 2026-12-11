import { displayUrl, externalHref } from './url-display';

describe('url-display', () => {
  describe('displayUrl', () => {
    it('يترك الرابط العربي كما هو', () => {
      expect(displayUrl('https://site.com/بحث')).toBe('https://site.com/بحث');
    });

    it('يفكّ الـpercent-encoding للعربي', () => {
      expect(displayUrl('https://site.com/%D8%A8%D8%AD%D8%AB')).toBe(
        'https://site.com/بحث',
      );
    });

    it('يشيل المسافات من الطرفين', () => {
      expect(displayUrl('  https://site.com/x  ')).toBe('https://site.com/x');
    });

    it('يُرجِع فارغًا لـnull/undefined/نص فارغ', () => {
      expect(displayUrl(null)).toBe('');
      expect(displayUrl(undefined)).toBe('');
      expect(displayUrl('')).toBe('');
      expect(displayUrl('   ')).toBe('');
    });

    it('لا يرمي error إذا لم يكن الـ% encoding صالحًا', () => {
      expect(displayUrl('https://site.com/100%')).toBe('https://site.com/100%');
    });
  });

  describe('externalHref', () => {
    it('يضيف https:// إذا لم يوجد scheme', () => {
      expect(externalHref('nature.com/paper')).toBe('https://nature.com/paper');
    });

    it('يترك الـscheme كما هو', () => {
      expect(externalHref('http://a.com')).toBe('http://a.com');
      expect(externalHref('https://a.com')).toBe('https://a.com');
      expect(externalHref('mailto:a@b.com')).toBe('mailto:a@b.com');
    });

    it('يترك الرابط النسبي الداخلي كما هو', () => {
      expect(externalHref('/admin/applications/123')).toBe(
        '/admin/applications/123',
      );
      expect(externalHref('//cdn.site.com/x')).toBe('//cdn.site.com/x');
    });

    it('يفكّ الترميز ويجعل الرابط absolute', () => {
      expect(externalHref('site.com/%D8%A8%D8%AD%D8%AB')).toBe(
        'https://site.com/بحث',
      );
    });

    it('يُرجِع فارغًا إذا كان الرابط فارغًا/ليس نصًا', () => {
      expect(externalHref('')).toBe('');
      expect(externalHref(null)).toBe('');
      expect(externalHref('   ')).toBe('');
    });
  });
});
