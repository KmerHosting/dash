import { describe, expect, it } from 'vitest';
import { PASSWORD_SYMBOLS, passwordRule } from '@/lib/password-copy';
import { assertSafePassword, isWeakPassword, meetsPasswordRule } from '@/lib/password-security';

describe('password rule', () => {
  it.each([...PASSWORD_SYMBOLS])('accepts %s', (symbol) => expect(meetsPasswordRule(`Abcdefgh12${symbol}`)).toBe(true));
  // Counted as symbols by the page before, refused by the server.
  it.each(['！', '。', '￥', '£', ' ', 'é'])('refuses "%s" as the only symbol', (symbol) => expect(meetsPasswordRule(`Abcdefgh12${symbol}`)).toBe(false));
  it('says the rule in the language of the page', async () => {
    await expect(assertSafePassword('Abcdefgh12！', 'zh-Hans')).rejects.toThrow('半角符号');
    expect(passwordRule('fr')).toContain('majuscule');
    expect(passwordRule('xx')).toBe(passwordRule('en'));
  });
  it('recognises the refusal of the server', () => {
    expect(isWeakPassword({ code: 'weak_password' })).toBe(true);
    expect(isWeakPassword(new Error('Password should contain at least one character of each: abc'))).toBe(true);
    expect(isWeakPassword(new Error('Failed to fetch'))).toBe(false);
  });
});
