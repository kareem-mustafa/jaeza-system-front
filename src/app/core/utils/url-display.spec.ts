import { displayUrl, externalHref } from './url-display';

describe('url-display', () => {
  describe('displayUrl', () => {
    it('سيب الرابط العربي زي ما هو', () => {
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

    it('يرجّع فاضي لـnull/undefined/نص فاضي', () => {
      expect(displayUrl(null)).toBe('');
      expect(displayUrl(undefined)).toBe('');
      expect(displayUrl('')).toBe('');
      expect(displayUrl('   ')).toBe('');
    });

    it('ما يرميش error لو الـ% مش encoding صالح', () => {
      expect(displayUrl('https://site.com/100%')).toBe('https://site.com/100%');
    });
  });

  describe('externalHref', () => {
    it('يضيف https:// لو مافيش scheme', () => {
      expect(externalHref('nature.com/paper')).toBe('https://nature.com/paper');
    });

    it('يخلي الـscheme زي ما هو', () => {
      expect(externalHref('http://a.com')).toBe('http://a.com');
      expect(externalHref('https://a.com')).toBe('https://a.com');
      expect(externalHref('mailto:a@b.com')).toBe('mailto:a@b.com');
    });

    it('يخلي الرابط النسبي الداخلي زي ما هو', () => {
      expect(externalHref('/admin/applications/123')).toBe(
        '/admin/applications/123',
      );
      expect(externalHref('//cdn.site.com/x')).toBe('//cdn.site.com/x');
    });

    it('يفكّ الترميز ويخلي الرابط absolute', () => {
      expect(externalHref('site.com/%D8%A8%D8%AD%D8%AB')).toBe(
        'https://site.com/بحث',
      );
    });

    it('يرجّع فاضي لو الرابط فاضي/مش نص', () => {
      expect(externalHref('')).toBe('');
      expect(externalHref(null)).toBe('');
      expect(externalHref('   ')).toBe('');
    });
  });
});
