import { getPixelNumber } from '../components/PixelNumber';

it('draws every digit differently and spaces them by one dot', () => {
  const digits = [...'0123456789'].map((digit) => getPixelNumber(digit).path);
  expect(new Set(digits).size).toBe(10);
  expect(getPixelNumber('7.5/15').columns).toBe(3 + 1 + 3 + 3 + 3 + 3 + 5);
});
