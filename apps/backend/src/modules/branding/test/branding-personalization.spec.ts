import { brandingInput } from '../branding.input';
import { normalizePanelFooterLinks } from '@shared/types';
describe('Branding personalization input', () => {
  const base = {
    panelName: 'Hosting',
    logoHash: null,
    iconHash: null,
    expectedUpdatedAt: null,
  };
  it('normalizes optional short names and accepts background and internal help links', () => {
    expect(
      brandingInput({
        ...base,
        shortName: '  Short  ',
        loginBackgroundHash: 'a'.repeat(64),
        loginBackgroundDim: 70,
        footerLinks: [{ kind: 'help', url: '/support' }],
      }),
    ).toMatchObject({
      shortName: 'Short',
      loginBackgroundDim: 70,
      footerLinks: [{ kind: 'help', url: '/support' }],
    });
  });
  it.each([-1, 91, 0.5, '50', null])(
    'rejects invalid dimming %p',
    (loginBackgroundDim) => {
      expect(() => brandingInput({ ...base, loginBackgroundDim })).toThrow(
        'INVALID_BRANDING_DIM',
      );
    },
  );
  it.each(['x'.repeat(25), 'a\nb', '<name>'])(
    'rejects an invalid short name',
    (shortName) => {
      expect(() => brandingInput({ ...base, shortName })).toThrow();
    },
  );
  it.each([
    'javascript:alert(1)',
    'data:text/html,hello',
    '//evil.example',
    '/\\evil.example',
    'https://user:password@example.com',
  ])('rejects unsafe footer URL %s', (url) => {
    expect(normalizePanelFooterLinks([{ kind: 'help', url }])).toBeNull();
  });
  it('rejects unknown and duplicate footer link kinds and preserves legacy request compatibility', () => {
    expect(
      normalizePanelFooterLinks([{ kind: 'unknown', url: '/support' }]),
    ).toBeNull();
    expect(
      normalizePanelFooterLinks([
        { kind: 'help', url: '/support' },
        { kind: 'help', url: '/other' },
      ]),
    ).toBeNull();
    expect(brandingInput(base)).toEqual(base);
  });
});
