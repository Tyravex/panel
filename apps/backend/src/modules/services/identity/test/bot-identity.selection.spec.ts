import { botIdentitySelection } from '../bot-identity.selection';
describe('Bot avatar source selection', () => {
  it('accepts only a source and nonsecret variable reference', () => {
    expect(
      botIdentitySelection({ source: 'file', key: 'TOKEN', refresh: '1' }),
    ).toEqual({ source: 'file', key: 'TOKEN' });
  });
  it.each([
    { source: ['file'] },
    { source: 'url', key: 'TOKEN' },
    { source: 'panel', token: 'not-accepted' },
    { key: 'PATH' },
    { refresh: ['1'] },
  ])('rejects malformed or credential-bearing input', (value) => {
    expect(() => botIdentitySelection(value)).toThrow();
  });
});
