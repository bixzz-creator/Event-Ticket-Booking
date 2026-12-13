import { describe, expect, it } from 'vitest';
import { applyEmailDomainSuggestion, suggestEmailDomain } from '../utils/emailDomainSuggestion';

describe('common email domain typo suggestions', () => {
  it('suggests gmail.com for gamil.com without treating the address as verified', () => {
    expect(suggestEmailDomain('merina@gamil.com')).toBe('gmail.com');
    expect(suggestEmailDomain('Merina@Gamil.COM')).toBe('gmail.com');
  });

  it('suggests other common provider typos', () => {
    expect(suggestEmailDomain('a@gmial.com')).toBe('gmail.com');
    expect(suggestEmailDomain('a@yahooo.com')).toBe('yahoo.com');
    expect(suggestEmailDomain('a@hotmal.com')).toBe('hotmail.com');
    expect(suggestEmailDomain('a@outlok.com')).toBe('outlook.com');
  });

  it('does not suggest a correction for legitimate custom domains or correct providers', () => {
    expect(suggestEmailDomain('merina@myvenue.in')).toBeNull();
    expect(suggestEmailDomain('merina@eventhub.local')).toBeNull();
    expect(suggestEmailDomain('merina@gmail.com')).toBeNull();
    expect(suggestEmailDomain('merina@company.co.uk')).toBeNull();
  });

  it('replaces only the domain when a suggestion is applied', () => {
    expect(applyEmailDomainSuggestion('Merina@gamil.com', 'gmail.com')).toBe('Merina@gmail.com');
  });
});
