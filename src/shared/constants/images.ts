/**
 * 이미지 리소스 상수
 * 모든 이미지 경로를 중앙에서 관리
 */

export const ICONS = {
  point: require('../../../assets/images/icons/point.png'),
  pencil: require('../../../assets/images/icons/pencil-line.png'),
  chevron: require('../../../assets/images/icons/chevron-right.png'),
  achievements_menu: require('../../../assets/images/icons/pixel-achievements.png'),
  pixel_shoes: require('../../../assets/images/icons/pixel-shoes.png'),
  avatar_menu: require('../../../assets/images/icons/pixel-avatar-menu.png'),
  avatar: require('../../../assets/images/icons/pixel-avatar.png'),
  store: require('../../../assets/images/icons/store.png'),
  confirm: require('../../../assets/images/icons/confirm.png'),
  treshcan: require('../../../assets/images/icons/treshcan.png'),
  shoe: require('../../../assets/images/icons/shoe.png'),
  unpack: require('../../../assets/images/icons/unpack.png'),
  chart: require('../../../assets/images/icons/chart-icon.png'),
  myinfo: require('../../../assets/images/icons/myinfo-icon.png'),
  google: require('../../../assets/images/icons/google.png'),
  apple: require('../../../assets/images/icons/apple.png'),
  title_run: require('../../../assets/images/title_run.png'),
  title_taeho: require('../../../assets/images/title_taeho.png'),
  // 리그 탭 아이콘 (TODO: 실제 리그 아이콘으로 교체 필요)
  league: require('../../../assets/images/icons/league.png'),
} as const;

/**
 * 리그 티어 이미지
 */
export const TIER_IMAGES = {
  BRONZE: require('../../../assets/images/tiers/bronze.png'),
  SILVER: require('../../../assets/images/tiers/silver.png'),
  GOLD: require('../../../assets/images/tiers/gold.png'),
  PLATINUM: require('../../../assets/images/tiers/platinum.png'),
  DIAMOND: require('../../../assets/images/tiers/diamond.png'),
  CHALLENGER: require('../../../assets/images/tiers/challenger.png'),
} as const;

export const ITEM_IMAGE = {
  // Armor
  Normal_Armor1: require('#/assets/items/Armor/Normal_Armor1.png'),
  New_Armor_01: require('#/assets/items/Armor/New_Armor_01.png'),
  New_Armor_02: require('#/assets/items/Armor/New_Armor_02.png'),
  New_Armor_03: require('#/assets/items/Armor/New_Armor_03.png'),
  New_Armor_04: require('#/assets/items/Armor/New_Armor_04.png'),
  New_Armor_05: require('#/assets/items/Armor/New_Armor_05.png'),
  New_Armor_06: require('#/assets/items/Armor/New_Armor_06.png'),
  New_Armor_07: require('#/assets/items/Armor/New_Armor_07.png'),
  New_Armor_08: require('#/assets/items/Armor/New_Armor_08.png'),
  New_Armor_09: require('#/assets/items/Armor/New_Armor_09.png'),
  New_Armor_10: require('#/assets/items/Armor/New_Armor_10.png'),
  New_Armor_12: require('#/assets/items/Armor/New_Armor_12.png'),

  // Cloth
  'solar-top': require('#/assets/items/Sprout/solar-top.png'),
  'aurora-top': require('#/assets/items/Sprout/aurora-top.png'),
  'rally-top': require('#/assets/items/Sprout/rally-top.png'),
  'morning-top': require('#/assets/items/Sprout/morning-top.png'),
  'strawberry-top': require('#/assets/items/Sprout/strawberry-top.png'),
  'mooncat-top': require('#/assets/items/Sprout/mooncat-top.png'),
  'golden-top': require('#/assets/items/Sprout/golden-top.png'),
  Normal_Cloth1: require('#/assets/items/Sprout/Normal_Cloth1.png'),
  New_Cloth_01: require('#/assets/items/Sprout/New_Cloth_01.png'),
  New_Cloth_02: require('#/assets/items/Sprout/New_Cloth_02.png'),
  New_Cloth_03: require('#/assets/items/Sprout/New_Cloth_03.png'),
  New_Cloth_04: require('#/assets/items/Sprout/New_Cloth_04.png'),
  New_Cloth_05: require('#/assets/items/Sprout/New_Cloth_05.png'),
  New_Cloth_06: require('#/assets/items/Sprout/New_Cloth_06.png'),
  New_Cloth_07: require('#/assets/items/Sprout/New_Cloth_07.png'),
  New_Cloth_08: require('#/assets/items/Sprout/New_Cloth_08.png'),
  New_Cloth_09: require('#/assets/items/Sprout/New_Cloth_09.png'),
  New_Cloth_10: require('#/assets/items/Sprout/New_Cloth_10.png'),
  New_Cloth_11: require('#/assets/items/Sprout/New_Cloth_11.png'),
  New_Cloth_12: require('#/assets/items/Sprout/New_Cloth_12.png'),

  // Hair
  'solar-hair': require('#/assets/items/Hair/1/solar-hair.png'),
  'aurora-hair': require('#/assets/items/Hair/1/aurora-hair.png'),
  'rally-hair': require('#/assets/items/Hair/1/rally-hair.png'),
  'morning-hair': require('#/assets/items/Hair/1/morning-hair.png'),
  'strawberry-hair': require('#/assets/items/Hair/1/strawberry-hair.png'),
  'mooncat-hair': require('#/assets/items/Hair/1/mooncat-hair.png'),
  Normal_Hair1: require('#/assets/items/Hair/1/Normal_Hair1.png'),
  Normal_Hair2: require('#/assets/items/Hair/1/Normal_Hair2.png'),
  Normal_Hair3: require('#/assets/items/Hair/1/Normal_Hair3.png'),
  Normal_Hair4: require('#/assets/items/Hair/1/Normal_Hair4.png'),
  Normal_Hair5: require('#/assets/items/Hair/1/Normal_Hair5.png'),
  Normal_Hair6: require('#/assets/items/Hair/1/Normal_Hair6.png'),
  Normal_Hair7: require('#/assets/items/Hair/1/Normal_Hair7.png'),
  Normal_Hair8: require('#/assets/items/Hair/1/Normal_Hair8.png'),
  Normal_Hair9: require('#/assets/items/Hair/1/Normal_Hair9.png'),
  Normal_Hair10: require('#/assets/items/Hair/1/Normal_Hair10.png'),
  Normal_Hair11: require('#/assets/items/Hair/1/Normal_Hair11.png'),
  Normal_Hair12: require('#/assets/items/Hair/1/Normal_Hair12.png'),
  Normal_Hair13: require('#/assets/items/Hair/1/Normal_Hair13.png'),
  New_Hair_01: require('#/assets/items/Hair/1/New_Hair_01.png'),
  New_Hair_02: require('#/assets/items/Hair/1/New_Hair_02.png'),
  New_Hair_03: require('#/assets/items/Hair/1/New_Hair_03.png'),
  New_Hair_04: require('#/assets/items/Hair/1/New_Hair_04.png'),
  New_Hair_05: require('#/assets/items/Hair/1/New_Hair_05.png'),
  New_Hair_06: require('#/assets/items/Hair/1/New_Hair_06.png'),
  New_Hair_07: require('#/assets/items/Hair/1/New_Hair_07.png'),
  New_Hair_08: require('#/assets/items/Hair/1/New_Hair_08.png'),
  New_Hair_09: require('#/assets/items/Hair/1/New_Hair_09.png'),
  New_Hair_10: require('#/assets/items/Hair/1/New_Hair_10.png'),
  New_Hair_11: require('#/assets/items/Hair/1/New_Hair_11.png'),
  New_Hair_12: require('#/assets/items/Hair/1/New_Hair_12.png'),
  New_Hair_13: require('#/assets/items/Hair/1/New_Hair_13.png'),
  New_Hair_14: require('#/assets/items/Hair/1/New_Hair_14.png'),
  New_Hair_15: require('#/assets/items/Hair/1/New_Hair_15.png'),
  New_Hair_16: require('#/assets/items/Hair/1/New_Hair_16.png'),
  New_Hair_17: require('#/assets/items/Hair/1/New_Hair_17.png'),
  New_Hair_18: require('#/assets/items/Hair/1/New_Hair_18.png'),
  New_Hair_19: require('#/assets/items/Hair/1/New_Hair_19.png'),
  New_Hair_20: require('#/assets/items/Hair/1/New_Hair_20.png'),

  // Helmet
  Normal_Helmet1: require('#/assets/items/Helmet/Normal_Helmet1.png'),
  Normal_Helmet2: require('#/assets/items/Helmet/Normal_Helmet2.png'),
  Normal_Helmet3: require('#/assets/items/Helmet/Normal_Helmet3.png'),
  New_Helmet_01: require('#/assets/items/Helmet/New_Helmet_01.png'),
  New_Helmet_02: require('#/assets/items/Helmet/New_Helmet_02.png'),
  New_Helmet_03: require('#/assets/items/Helmet/New_Helmet_03.png'),
  New_Helmet_04: require('#/assets/items/Helmet/New_Helmet_04.png'),
  New_Helmet_05: require('#/assets/items/Helmet/New_Helmet_05.png'),
  New_Helmet_06: require('#/assets/items/Helmet/New_Helmet_06.png'),
  New_Helmet_07: require('#/assets/items/Helmet/New_Helmet_07.png'),
  New_Helmet_08: require('#/assets/items/Helmet/New_Helmet_08.png'),
  New_Helmet_09: require('#/assets/items/Helmet/New_Helmet_09.png'),
  New_Helmet_10: require('#/assets/items/Helmet/New_Helmet_10.png'),

  // Pant
  'solar-bottom': require('#/assets/items/Sprout/solar-bottom.png'),
  'aurora-bottom': require('#/assets/items/Sprout/aurora-bottom.png'),
  'rally-bottom': require('#/assets/items/Sprout/rally-bottom.png'),
  'morning-bottom': require('#/assets/items/Sprout/morning-bottom.png'),
  'strawberry-bottom': require('#/assets/items/Sprout/strawberry-bottom.png'),
  'mooncat-bottom': require('#/assets/items/Sprout/mooncat-bottom.png'),
  'golden-bottom': require('#/assets/items/Sprout/golden-bottom.png'),
  New_Pant_01: require('#/assets/items/Sprout/New_Pant_01.png'),
  New_Pant_02: require('#/assets/items/Sprout/New_Pant_02.png'),
  New_Pant_03: require('#/assets/items/Sprout/New_Pant_03.png'),
  New_Pant_04: require('#/assets/items/Sprout/New_Pant_04.png'),
  New_Pant_05: require('#/assets/items/Sprout/New_Pant_05.png'),
  New_Pant_06: require('#/assets/items/Sprout/New_Pant_06.png'),
  New_Pant_07: require('#/assets/items/Sprout/New_Pant_07.png'),
  New_Pant_08: require('#/assets/items/Sprout/New_Pant_08.png'),
  New_Pant_09: require('#/assets/items/Sprout/New_Pant_09.png'),
  New_Pant_10: require('#/assets/items/Sprout/New_Pant_10.png'),
  New_Pant_11: require('#/assets/items/Sprout/New_Pant_11.png'),
  New_Shoe_01: require('#/assets/items/Sprout/New_Shoe_01.png'),
  New_Shoe_02: require('#/assets/items/Sprout/New_Shoe_02.png'),
  New_Shoe_03: require('#/assets/items/Sprout/New_Shoe_03.png'),
  New_Shoe_04: require('#/assets/items/Sprout/New_Shoe_04.png'),
  New_Shoe_05: require('#/assets/items/Sprout/New_Shoe_05.png'),
  New_Shoe_06: require('#/assets/items/Sprout/New_Shoe_06.png'),
  New_Shoe_07: require('#/assets/items/Sprout/New_Shoe_07.png'),
  New_Shoe_08: require('#/assets/items/Sprout/New_Shoe_08.png'),
  New_Shoe_09: require('#/assets/items/Sprout/New_Shoe_09.png'),
  New_Shoe_10: require('#/assets/items/Sprout/New_Shoe_10.png'),
  New_Shoe_11: require('#/assets/items/Sprout/New_Shoe_11.png'),
  New_Shoe_12: require('#/assets/items/Sprout/New_Shoe_12.png'),
  'solar-shoes': require('#/assets/items/Sprout/solar-shoes.png'),
  'aurora-shoes': require('#/assets/items/Sprout/aurora-shoes.png'),
  'rally-shoes': require('#/assets/items/Sprout/rally-shoes.png'),
  'morning-shoes': require('#/assets/items/Sprout/morning-shoes.png'),
  'strawberry-shoes': require('#/assets/items/Sprout/strawberry-shoes.png'),
  'mooncat-shoes': require('#/assets/items/Sprout/mooncat-shoes.png'),
  'golden-shoes': require('#/assets/items/Sprout/golden-shoes.png'),
  New_Pant_12: require('#/assets/items/Sprout/New_Pant_12.png'),
} as const;

/**
 * 공유 에디터 배경 썸네일 이미지
 */
export const BACKGROUND_THUMBNAILS = {
  bg_apricot: require('../../../assets/character/scene/apricot-track.png'),
  bg_river: require('../../../assets/images/backgrounds/bg_river.jpg'),
} as const;

export type BackgroundThumbnailKey = keyof typeof BACKGROUND_THUMBNAILS;

// 아이콘 이름 타입
export type IconName = keyof typeof ICONS;

export type ItemImage = keyof typeof ITEM_IMAGE;
