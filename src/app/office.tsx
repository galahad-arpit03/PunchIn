import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Field, Group, Screen, Section, Stepper, T } from '@/components/ui';
import { ZoneDiagram } from '@/components/visuals';
import { useBusy, useStore } from '@/data/store';
import { formatDistance, parseCoordinates } from '@/lib/attendance';
import { currentPosition } from '@/lib/location';
import { space } from '@/lib/theme';

const GAP = 30;

export default function OfficeSetup() {
  const { office, saveOffice } = useStore();
  const [busy, run] = useBusy();
  const [name, setName] = useState(office?.name ?? '');
  const [coords, setCoords] = useState(office ? `${office.latitude}, ${office.longitude}` : '');
  const [punchRadius, setPunchRadius] = useState(office?.punchRadius ?? 100);
  const [exitRadius, setExitRadius] = useState(office?.exitRadius ?? 150);
  const [tried, setTried] = useState(false);
  const [locating, locate] = useBusy();
  const [note, setNote] = useState<string | null>(null);

  const useHere = () =>
    locate(async () => {
      const fix = await currentPosition();
      if (fix === 'denied') return setNote('Allow location for PunchIn to use this.');
      if (fix === 'failed') return setNote('Couldn’t get your location. Try again, or paste coordinates.');
      setCoords(`${fix.latitude.toFixed(6)}, ${fix.longitude.toFixed(6)}`);
      const spread = Math.round(fix.accuracy ?? 999);
      setNote(spread > 30
        ? `Filled in, but only accurate to about ${formatDistance(spread)}. For a better result, stand outside the building and try again.`
        : `Filled in from your phone, accurate to about ${formatDistance(spread)}.`);
    });

  const point = parseCoordinates(coords);
  const nameError = name.trim() ? null : 'Give this office a name';
  const coordsError = point ? null : 'Enter latitude and longitude, like 19.0176, 72.8562';

  const changePunch = (next: number) => {
    setPunchRadius(next);
    setExitRadius((e) => Math.max(e, next + GAP));
  };
  const save = async () => {
    setTried(true);
    if (!point || nameError) return;
    if (await run(() => saveOffice({ name: name.trim(), ...point, punchRadius, exitRadius }))) router.back();
  };

  return (
    <Screen footer={<Button label="Save office" busy={busy} onPress={save} />}>
      <Field label="Office name" value={name} onChangeText={setName} error={tried ? nameError : null} />
      <View style={{ gap: space.s }}>
        <Field
          label="Coordinates" value={coords} error={tried ? coordsError : null}
          onChangeText={(t) => { setCoords(t); setNote(null); }} placeholder="19.0176, 72.8562"
          hint={note ?? 'Use your location while standing at the office, or paste the two numbers from Google Maps.'}
          autoCorrect={false}
        />
        <Button compact kind="secondary" icon="crosshair" label="Use my current location" busy={locating} onPress={useHere} />
      </View>
      <Section title="Zone">
        <Group>
          <ZoneDiagram punchRadius={punchRadius} exitRadius={exitRadius} />
          <Stepper
            label="Punch-in area" detail="Solid circle" value={`${punchRadius} m`}
            onLess={punchRadius > 50 ? () => changePunch(punchRadius - 10) : undefined}
            onMore={punchRadius < 250 ? () => changePunch(punchRadius + 10) : undefined}
          />
          <Stepper
            label="Auto punch-out" detail="Dashed circle" value={`${exitRadius} m`}
            onLess={exitRadius > punchRadius + GAP ? () => setExitRadius(exitRadius - 10) : undefined}
            onMore={exitRadius < 300 ? () => setExitRadius(exitRadius + 10) : undefined}
          />
        </Group>
        {punchRadius < 100 && (
          <T variant="small" soft>GPS can be off by 20–50 m indoors. Below 100 m, some people at their desks may not be able to punch in.</T>
        )}
      </Section>
    </Screen>
  );
}
