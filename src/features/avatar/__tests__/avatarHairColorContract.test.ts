import { getHairColorByHex } from '~/features/avatar/models/avatarConstants';

it.each([
  ['#000', 1, '#000000', '#323344'],
  ['#9370db', 6, '#9370DB', '#A385D6'],
  ['#fff', 7, '#FFFFFF', '#DEE3EC'],
] as const)('maps %s to the stored dye and its display color', (input, id, hex, displayHex) => {
  expect(getHairColorByHex(input)).toMatchObject({ id, hex, displayHex });
});
