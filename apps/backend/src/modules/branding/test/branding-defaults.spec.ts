import { createDefaultPanelFooterLinks } from '@shared/types';
import { fillEmptyBrandingDefaults } from '../branding-defaults';
describe('Explicit branding default fill', () => {
  it('fills empty values with the approved project links and name', () => {
    expect(
      fillEmptyBrandingDefaults({ shortName: null, footerLinks: [] }),
    ).toEqual({
      shortName: 'Tyravex',
      footerLinks: createDefaultPanelFooterLinks(),
    });
  });
  it('preserves a custom short name and every configured link', () => {
    const help = { kind: 'help', url: 'https://example.com/custom-help' };
    const value = fillEmptyBrandingDefaults({
      shortName: 'Tyra',
      footerLinks: [help],
    });
    expect(value.shortName).toBe('Tyra');
    expect(value.footerLinks[0]).toEqual(help);
    expect(value.footerLinks).toHaveLength(3);
    expect(fillEmptyBrandingDefaults(value)).toEqual(value);
  });
  it('does not replace malformed existing data and returns fresh default objects', () => {
    expect(() =>
      fillEmptyBrandingDefaults({
        shortName: null,
        footerLinks: [{ kind: 'unknown', url: 'javascript:alert(1)' }],
      }),
    ).toThrow();
    const first = createDefaultPanelFooterLinks();
    first[0].url = '/changed';
    expect(createDefaultPanelFooterLinks()[0].url).toBe(
      'https://github.com/Tyravex/panel/issues',
    );
  });
});
