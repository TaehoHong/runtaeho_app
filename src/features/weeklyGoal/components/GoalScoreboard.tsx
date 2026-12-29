import { Pressable, StyleSheet, View } from 'react-native';
import { fitDot, getPixelNumber, PixelNumber } from '~/shared/components/pixel/PixelNumber';
import { NativeText as Text } from '~/shared/components/typography';
import type { GoalProgress } from '../models/WeeklyGoal';
import { PixelFlame } from './PixelFlame';

// Shares the outline and shadow colours of the pixel runner standing next to it.
const FRAME = '#25224D';
const PANEL = '#343066';
const UNLIT = '#55509A';
const LIT = '#B8F23A';
const ACHIEVED = '#FFD84A';
const PLATE = '#4A2B3F';

// Sizes in scene pixels, multiplied by the scale of the river background.
const WIDTH = 25;
const HEIGHT = 22;
const LEG_HEIGHT = 9;
const GROUND = 21;
const RUNNER_GAP = 12;
const CONTENT_WIDTH = 21;
const BAR_WIDTH = 19;
const KM_GAP = 4;

interface GoalScoreboardProps {
  /** Screen points per background pixel. */
  scale: number;
  sceneWidth: number;
  /** Progress to light up, or a short instruction when there is none. */
  content: GoalProgress | string;
  streakWeeks: number;
  accessibilityLabel: string;
  onPress: () => void;
}

export function GoalScoreboard({
  scale,
  sceneWidth,
  content,
  streakWeeks,
  accessibilityLabel,
  onPress,
}: GoalScoreboardProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [
        styles.board,
        {
          left: sceneWidth / 2 - (RUNNER_GAP + WIDTH) * scale,
          bottom: GROUND * scale,
          width: WIDTH * scale,
          height: (HEIGHT + LEG_HEIGHT) * scale,
        },
        pressed && styles.pressed,
      ]}
    >
      {[4, WIDTH - 6].map((left) => (
        <View
          key={left}
          style={[
            styles.frame,
            {
              left: left * scale,
              width: 2 * scale,
              top: HEIGHT * scale,
              height: LEG_HEIGHT * scale,
            },
          ]}
        />
      ))}
      <View style={[styles.frame, { top: 0, height: HEIGHT * scale, left: scale, right: scale }]} />
      <View
        style={[styles.frame, { top: scale, height: (HEIGHT - 2) * scale, left: 0, right: 0 }]}
      />
      <View
        style={[
          styles.panel,
          { top: scale, height: (HEIGHT - 2) * scale, left: scale, right: scale, gap: 3 * scale },
        ]}
      >
        {typeof content === 'string' ? (
          // Part of a fixed picture; the button label carries the text for large font sizes.
          <Text
            style={[styles.instruction, { fontSize: scale * 5.4, lineHeight: scale * 7 }]}
            numberOfLines={content.includes('\n') ? 2 : 1}
            adjustsFontSizeToFit
            minimumFontScale={0.5}
            allowFontScaling={false}
          >
            {content}
          </Text>
        ) : (
          <Progress progress={content} scale={scale} />
        )}
      </View>
      {streakWeeks > 0 && <StreakPlate weeks={streakWeeks} scale={scale} />}
    </Pressable>
  );
}

function Progress({ progress, scale }: { progress: GoalProgress; scale: number }) {
  const color = progress.isAchieved ? ACHIEVED : LIT;
  const value = `${progress.current}/${progress.target}`;
  const kmDot = scale * 0.425;
  const kmWidth = progress.isDistance ? getPixelNumber('km').columns * kmDot + KM_GAP : 0;
  const available = CONTENT_WIDTH * scale - kmWidth;
  const dot = fitDot(Math.min(scale * 1.5, available / getPixelNumber(value).columns));
  return (
    <>
      <View style={styles.number}>
        <PixelNumber value={value} color={color} dot={dot} />
        {progress.isDistance && <PixelNumber value="km" color={color} dot={kmDot} />}
      </View>
      <View style={[styles.bar, { width: BAR_WIDTH * scale, height: 2 * scale }]}>
        {Array.from({ length: progress.segments }, (_, index) => (
          <View
            key={index}
            style={[
              styles.segment,
              { backgroundColor: index < progress.litSegments ? color : UNLIT },
            ]}
          />
        ))}
      </View>
    </>
  );
}

/** Hangs between the legs of the board. */
function StreakPlate({ weeks, scale }: { weeks: number; scale: number }) {
  const dot = scale * 0.65;
  const width = (weeks > 9 ? 17 : 13) * scale;
  return (
    <View
      style={[
        styles.plate,
        {
          top: (HEIGHT + 1) * scale,
          left: (WIDTH * scale - width) / 2,
          width,
          height: (LEG_HEIGHT - 1) * scale,
          borderWidth: scale,
          gap: dot,
        },
      ]}
    >
      <PixelFlame dot={scale * 0.5} />
      <PixelNumber value={String(weeks)} color={ACHIEVED} dot={dot} />
    </View>
  );
}

const styles = StyleSheet.create({
  board: { position: 'absolute' },
  pressed: { opacity: 0.8 },
  frame: { position: 'absolute', backgroundColor: FRAME },
  panel: {
    position: 'absolute',
    backgroundColor: PANEL,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  instruction: { fontFamily: 'Cafe24PROUP', fontWeight: '400', textAlign: 'center', color: LIT },
  number: { flexDirection: 'row', alignItems: 'flex-end', gap: KM_GAP },
  bar: { flexDirection: 'row', gap: 2 },
  segment: { flex: 1 },
  plate: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PLATE,
    borderColor: FRAME,
  },
});
