import { getHairColorByHex } from '~/features/avatar/models/avatarConstants';

describe('avatar hair color contract', () => {
  it.each([
    [1, '#000000', '#323344', '차콜 블랙'],
    [6, '#9370DB', '#A385D6', '라벤더'],
  ] as const)(
    'keeps saved color %s associated with its swatch and name',
    (id, hex, displayHex, name) => {
      expect(getHairColorByHex(hex.toLowerCase())).toMatchObject({ id, hex, displayHex, name });
    },
  );

  it('maps backend black hex (#000000) to black hair color id', () => {
    expect(getHairColorByHex('#000000')?.id).toBe(1);
    expect(getHairColorByHex('#000')?.id).toBe(1);
    expect(getHairColorByHex('#fff')?.id).toBe(7);
  });
});
