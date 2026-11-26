import { brandingHash, brandingInput, brandingKind } from '../branding.input';

describe('Panel branding input', () => {
  const valid = {
    panelName: 'My panel',
    logoHash: null,
    iconHash: null,
    expectedUpdatedAt: null,
  };

  it('normalizes a Unicode name while preserving the explicit reset fields', () => {
    expect(brandingInput({ ...valid, panelName: '  Mój   panel  ' })).toEqual({
      ...valid,
      panelName: 'Mój panel',
    });
  });

  it.each([
    null,
    [],
    {},
    { ...valid, showPoweredBy: false },
    { ...valid, logoHash: undefined },
  ])('rejects incomplete or extra settings fields', (value) => {
    expect(() => brandingInput(value)).toThrow();
  });

  it.each(['', ' ', 'x'.repeat(61), '<script>', 'a\nb', 'a\u200bb'])(
    'rejects invalid panel names',
    (panelName) => {
      expect(() => brandingInput({ ...valid, panelName })).toThrow(
        'INVALID_PANEL_NAME',
      );
    },
  );

  it.each(['../file', 'A'.repeat(64), '0'.repeat(63), null])(
    'rejects unsafe asset identifiers',
    (hash) => {
      expect(() => brandingHash(hash)).toThrow('INVALID_BRANDING_ASSET');
    },
  );

  it('validates asset kinds and concurrency timestamps', () => {
    expect(brandingKind('logo')).toBe('logo');
    expect(brandingKind('icon')).toBe('icon');
    expect(() => brandingKind('avatar')).toThrow();
    expect(() =>
      brandingInput({ ...valid, expectedUpdatedAt: 'yesterday' }),
    ).toThrow();
    expect(
      brandingInput({ ...valid, expectedUpdatedAt: '2026-11-25T12:00:00.000Z' })
        .expectedUpdatedAt,
    ).toBe('2026-11-25T12:00:00.000Z');
  });
});
