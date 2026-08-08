/** avatar.recipe.json 계약 테스트 — 파싱·검증 + 배치(transform) 적용 */

import { applyAvatarRecipeTransform, parseAvatarRecipe } from './avatarRecipe';

const VALID_RECIPE = {
  schemaVersion: 1,
  viewport: { presetId: 'device', width: 390, height: 844 },
  transform: { x: 0.5, y: 0.62, scale: 2, rotation: 0 },
  items: { hair: { source: 'workspace', name: 'Pilot_Hair_01' } },
  colors: { hair: '#8B4513' },
  background: { type: 'color', value: '#FFFFFF' },
};

describe('parseAvatarRecipe', () => {
  it('유효한 레시피(JSON 문자열 포함)를 파싱한다', () => {
    const recipe = parseAvatarRecipe(JSON.stringify(VALID_RECIPE));
    expect(recipe.transform.y).toBeCloseTo(0.62, 10);
    expect(recipe.items.hair?.name).toBe('Pilot_Hair_01');
  });

  it('transform 좌표를 0..1로 클램프한다', () => {
    const recipe = parseAvatarRecipe({
      ...VALID_RECIPE,
      transform: { x: -0.5, y: 1.5, scale: 2, rotation: 0 },
    });
    expect(recipe.transform.x).toBe(0);
    expect(recipe.transform.y).toBe(1);
  });

  it('schemaVersion·transform이 잘못되면 던진다', () => {
    expect(() => parseAvatarRecipe({ ...VALID_RECIPE, schemaVersion: 2 })).toThrow();
    expect(() =>
      parseAvatarRecipe({ ...VALID_RECIPE, transform: { x: Number.NaN, y: 0, scale: 1, rotation: 0 } })
    ).toThrow();
  });
});

describe('applyAvatarRecipeTransform', () => {
  it('런타임에 위치·스케일·회전을 적용한다 — 서피스 배치 컨벤션과 동일 값', async () => {
    const runtime = {
      setCharacterPosition: jest.fn().mockResolvedValue(undefined),
      setCharacterScale: jest.fn().mockResolvedValue(undefined),
      setCharacterRotation: jest.fn().mockResolvedValue(undefined),
    };
    await applyAvatarRecipeTransform(runtime, parseAvatarRecipe(VALID_RECIPE));
    expect(runtime.setCharacterPosition).toHaveBeenCalledWith(0.5, 0.62);
    expect(runtime.setCharacterScale).toHaveBeenCalledWith(2);
    expect(runtime.setCharacterRotation).toHaveBeenCalledWith(0);
  });
});
