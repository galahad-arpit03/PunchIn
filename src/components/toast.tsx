import { useEffect, useState } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStore } from '@/data/store';
import { color, radius, space } from '@/lib/theme';
import { Icon, T } from './ui';

export function ToastHost() {
  const { toast } = useStore();
  // A new key restarts the animation for every message.
  return toast && <ToastMessage key={toast.id} text={toast.text} problem={toast.problem} />;
}

function ToastMessage({ text, problem }: { text: string; problem: boolean }) {
  const { bottom } = useSafeAreaInsets();
  const [done, setDone] = useState(false);
  const [anim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const run = Animated.sequence([
      Animated.timing(anim, { toValue: 1, duration: 180, useNativeDriver: true }),
      Animated.delay(2600),
      Animated.timing(anim, { toValue: 0, duration: 180, useNativeDriver: true }),
    ]);
    run.start(({ finished }) => finished && setDone(true));
    return () => run.stop();
  }, [anim]);

  if (done) return null;
  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      pointerEvents="none"
      style={[
        styles.toast,
        { bottom: bottom + 88, opacity: anim, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] },
      ]}>
      <Icon name={problem ? 'alert-circle' : 'check'} tint={problem ? '#FFB4B4' : '#8FE0C8'} size={18} />
      <T variant="small" tint="#FFFFFF" style={{ flexShrink: 1 }}>{text}</T>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute', alignSelf: 'center', maxWidth: '90%', flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: color.ink, paddingHorizontal: space.m, paddingVertical: 12, borderRadius: radius.m,
  },
});
