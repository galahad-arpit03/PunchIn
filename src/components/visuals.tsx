import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { color, tone } from '@/lib/theme';
import type { DayStatus } from '@/lib/types';

/** Progress towards the required hours. */
export function Ring({ progress, fill, size = 248, children }: { progress: number; fill: string; size?: number; children: ReactNode }) {
  const stroke = 14;
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  const filled = length * Math.min(1, Math.max(0, progress));

  return (
    <View style={{ width: size, height: size, alignSelf: 'center' }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color.track} strokeWidth={stroke} fill="none" />
        {progress > 0 && (
          <Circle
            cx={size / 2} cy={size / 2} r={r} stroke={fill} strokeWidth={stroke} fill="none" strokeLinecap="round"
            strokeDasharray={`${filled} ${length}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </Svg>
      <View style={styles.middle}>{children}</View>
    </View>
  );
}

/** Each status has its own shape, so the calendar still reads without colour. */
export function StatusMark({ status, size = 10 }: { status: DayStatus; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 12 12">
      {status === 'full' && <Circle cx={6} cy={6} r={5.5} fill={color.full} />}
      {status === 'half' && (
        <>
          <Circle cx={6} cy={6} r={4.6} stroke={color.half} strokeWidth={1.8} fill="none" />
          <Path d="M6 1.4a4.6 4.6 0 0 0 0 9.2z" fill={color.half} />
        </>
      )}
      {status === 'incomplete' && <Circle cx={6} cy={6} r={4.6} stroke={color.neutral} strokeWidth={1.8} fill="none" />}
      {status === 'absent' && <Path d="M2 2l8 8M10 2l-8 8" stroke={color.absent} strokeWidth={2.2} strokeLinecap="round" />}
      {status === 'wfh' && <Path d="M6 .6L11.6 5.6V11.4H.4V5.6z" fill={color.wfh} />}
      {status === 'ongoing' && <Circle cx={6} cy={6} r={3.5} fill={tone.working.fill} stroke={tone.working.text} strokeWidth={1} />}
    </Svg>
  );
}

/** The office zone, drawn to scale. Solid: punches allowed. Dashed: auto punch-out. */
export function ZoneDiagram({ punchRadius, exitRadius }: { punchRadius: number; exitRadius: number }) {
  const w = 320;
  const h = 216;
  const c = { x: w / 2, y: h / 2 };
  const outer = 96;
  const scale = outer / Math.max(300, exitRadius);
  const exit = Math.max(26, exitRadius * scale);
  const inner = Math.max(18, punchRadius * scale);
  return (
    <View
      style={styles.zone}
      accessible
      accessibilityLabel={`Punching allowed within ${punchRadius} metres. Auto punch-out beyond ${exitRadius} metres.`}>
      <Svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`}>
        {[-120, -60, 60, 120].map((d) => (
          <Line key={`v${d}`} x1={c.x + d} y1={0} x2={c.x + d} y2={h} stroke="#CFE3DC" strokeWidth={1} />
        ))}
        {[-60, 60].map((d) => (
          <Line key={`h${d}`} x1={-200} y1={c.y + d} x2={w + 200} y2={c.y + d} stroke="#CFE3DC" strokeWidth={1} />
        ))}
        <Circle cx={c.x} cy={c.y} r={exit} fill="#FFFFFF" fillOpacity={0.55} stroke={color.brand} strokeWidth={1.5} strokeDasharray="5 5" />
        <Circle cx={c.x} cy={c.y} r={inner} fill={color.full} fillOpacity={0.22} stroke={color.full} strokeWidth={1.5} />
        <Path
          d={`M${c.x} ${c.y + 3}c-6-7-9-11-9-15a9 9 0 0 1 18 0c0 4-3 8-9 15z`}
          fill={color.brand}
        />
        <Circle cx={c.x} cy={c.y - 12} r={3.2} fill="#FFFFFF" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  middle: { ...StyleSheet.absoluteFill as object, alignItems: 'center', justifyContent: 'center' },
  zone: { backgroundColor: color.brandTint },
});
