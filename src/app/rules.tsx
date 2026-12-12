import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button, Group, Screen, Section, Stepper, T } from '@/components/ui';
import { useBusy, useStore } from '@/data/store';
import { color, font, radius, space } from '@/lib/theme';

const days = [['Mon', 1], ['Tue', 2], ['Wed', 3], ['Thu', 4], ['Fri', 5], ['Sat', 6], ['Sun', 0]] as const;

export default function RulesScreen() {
  const { rules, saveRules } = useStore();
  const [busy, run] = useBusy();
  const [minutes, setMinutes] = useState(rules.requiredMinutes);
  const [off, setOff] = useState(rules.weeklyOff);
  const toggle = (d: number) => setOff((o) => (o.includes(d) ? o.filter((x) => x !== d) : [...o, d]));
  const save = async () => {
    if (await run(() => saveRules({ requiredMinutes: minutes, weeklyOff: off }))) router.back();
  };
  const hours = `${minutes / 60} h`;

  return (
    <Screen footer={<Button label="Save rules" busy={busy} onPress={save} />}>
      <Section>
        <Group>
          <Stepper
            first label="Full day" value={hours}
            onLess={minutes > 240 ? () => setMinutes(minutes - 30) : undefined}
            onMore={minutes < 720 ? () => setMinutes(minutes + 30) : undefined}
          />
        </Group>
        <T variant="small" soft>Counted from the first punch-in to the last punch-out. Breaks are included. Anything shorter is a half day.</T>
      </Section>
      <Section title="Weekly off">
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {days.map(([label, d]) => {
            const on = off.includes(d);
            return (
              <Pressable
                key={d} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={() => toggle(d)}
                style={{
                  flex: 1, minHeight: 48, borderRadius: radius.s, alignItems: 'center', justifyContent: 'center', borderWidth: 1,
                  borderColor: on ? color.brand : color.line, backgroundColor: on ? color.brand : color.surface,
                }}>
                <T variant="small" maxFontSizeMultiplier={1.1} tint={on ? '#FFFFFF' : color.ink} style={{ fontFamily: font.medium }}>{label}</T>
              </Pressable>
            );
          })}
        </View>
        <T variant="small" soft style={{ marginTop: space.xs }}>Nobody is marked absent on these days.</T>
      </Section>
    </Screen>
  );
}
