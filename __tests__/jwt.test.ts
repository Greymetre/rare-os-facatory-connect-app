import { base64url, nameInToken } from '../src/jwt';

const token = (claims: unknown) =>
  'header.' + Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url') + '.signature';

describe('reading the signed-in name out of the token', () => {
  it('decodes a name with letters that are not ASCII', () => {
    // A floor supervisor's name may be in Devanagari. A header that prints mojibake is a header
    // nobody believes the rest of.
    const payload = { name: 'राहुल शर्मा', email: 'rahul@nilkamal.test' };
    expect(JSON.parse(base64url(token(payload).split('.')[1]))).toEqual(payload);
    expect(nameInToken(token(payload))?.name).toBe('राहुल शर्मा');
  });

  it('falls back to the address when the token carries no name', () => {
    expect(nameInToken(token({ preferred_username: 'operator1@greymetre.io' }))).toEqual({
      name: 'operator1@greymetre.io',
      email: 'operator1@greymetre.io',
    });
  });

  it('answers nothing, rather than throwing, for a token it cannot read', () => {
    expect(nameInToken(null)).toBeNull();
    expect(nameInToken('')).toBeNull();
    expect(nameInToken('not-a-token')).toBeNull();
    expect(nameInToken('header.@@@@.signature')).toBeNull();
    expect(nameInToken(token({ email: '' }))).toBeNull();
  });
});
