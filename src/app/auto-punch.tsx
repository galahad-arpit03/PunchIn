import { View } from 'react-native';

import { PhoneNotice } from '@/components/phone-notice';
import { Button, Group, Icon, Notice, Row, Screen, Section, T } from '@/components/ui';
import { useBusy, useStore } from '@/data/store';
import { isOn, turnOnLocationAccuracy, askBattery, askLocationAlways, askNotifications, autoPunchAvailable, syncAutoPunch, useReadiness } from '@/lib/autopunch';
import { color, space } from '@/lib/theme';

function Step({ done, title, detail, action, onPress, first, busy }: {
  done: boolean; title: string; detail: string; action: string; onPress: () => void; first?: boolean; busy?: boolean;
}) {
  return (
    <Row
      first={first}
      left={<Icon name={done ? 'check-circle' : 'circle'} tint={done ? color.full : color.inkSoft} />}
      title={title}
      detail={detail}
      right={done ? undefined : <Button compact kind="secondary" label={action} busy={busy} onPress={onPress} />}
    />
  );
}

export default function AutoPunch() {
  const { me, office, phone, notify } = useStore();
  const [ready, check] = useReadiness();
  const [busy, run] = useBusy();

  if (!autoPunchAvailable) {
    return (
      <Screen>
        <Notice
          icon="smartphone"
          title="Needs the PunchIn app"
          detail="You’re using Expo Go, which can’t run in the background. Install the PunchIn app to punch automatically."
        />
      </Screen>
    );
  }
  if (!ready) return <Screen><T soft>Checking your phone…</T></Screen>;

  // Permissions are only worth asking for on the phone that may punch.
  if (phone !== 'this') return <Screen><PhoneNotice /></Screen>;

  const allSet = isOn(ready);

  const turnOnLocation = () =>
    run(async () => {
      const ok = await askLocationAlways();
      if (!ok) notify('Choose “Allow all the time” to punch automatically', true);
      else {
        const problem = await syncAutoPunch(me.id, office, phone);
        if (problem) notify(problem, true);
      }
      check();
    });

  return (
    <Screen>
      <View style={{ gap: space.s }}>
        <T soft>
          PunchIn punches you in once you’ve been at {office?.name ?? 'the office'} for 3 minutes, from the time you arrived, and out when you leave,
          even when the app is closed. Each day, confirm your first arrival with your fingerprint or face within 30 minutes.
        </T>
      </View>

      {allSet ? (
        <Notice good icon="check-circle" title="Automatic punching is on" detail={`Watching ${office?.name}.`} />
      ) : ready.status?.problem ? (
        <Notice
          title="Automatic punching isn’t working"
          detail={ready.status.problem}
          action={
            <Button
              compact
              kind="secondary"
              label={ready.status.problem.includes('Location is off') ? 'Turn on' : 'Try again'}
              busy={busy}
              style={{ alignSelf: 'flex-start', marginTop: space.s }}
              onPress={() =>
                run(async () => {
                  if (ready.status?.problem?.includes('Location is off')) await turnOnLocationAccuracy();
                  const problem = await syncAutoPunch(me.id, office, phone);
                  if (problem) notify(problem, true);
                  check();
                })
              }
            />
          }
        />
      ) : null}

      <Section title="Set up">
        <Group>
          <Step
            first
            done={ready.location === 'always'}
            title="Location: Allow all the time"
            detail={ready.location === 'while-using' ? 'Now: only while using the app' : 'Needed to notice when you arrive and leave'}
            action="Allow"
            busy={busy}
            onPress={turnOnLocation}
          />
          <Step
            done={ready.battery}
            title="Don’t restrict battery"
            detail="Stops the phone from putting PunchIn to sleep"
            action="Allow"
            onPress={() => { askBattery(); }}
          />
          <Step
            done={ready.notifications}
            title="Notifications"
            detail="Tells you when to confirm your arrival"
            action="Allow"
            onPress={() => run(async () => { await askNotifications(); check(); })}
          />
        </Group>
        <T variant="small" soft>
          On Xiaomi, Oppo, Vivo, Realme and OnePlus phones, also allow PunchIn to “Autostart” in the phone’s settings, or
          automatic punches may not happen.
        </T>
      </Section>

      {ready.status?.lastEvent && (
        <Section title="Latest activity">
          <Group><Row first title={ready.status.lastEvent} /></Group>
        </Section>
      )}
    </Screen>
  );
}
