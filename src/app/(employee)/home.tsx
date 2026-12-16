import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Switch, View } from 'react-native';

import { PhoneNotice } from '@/components/phone-notice';
import { Button, Group, Icon, Notice, PageTitle, Row, Screen, T } from '@/components/ui';
import { Ring } from '@/components/visuals';
import { useBusy, useStore } from '@/data/store';
import { checkManualPunch, counted, dayTone, formatDistance, type PunchCheck } from '@/lib/attendance';
import { formatDuration, formatLongDate, formatTime } from '@/lib/dates';
import { isOn, autoPunchAvailable, useReadiness } from '@/lib/autopunch';
import { usePhoneLocation, type LocationState } from '@/lib/location';
import { color, font, space, tone } from '@/lib/theme';
import type { Office } from '@/lib/types';

export default function Home() {
  const { me, now, today, summary, dayPunches, rules, office, phone, arrivals, punch, confirmArrival, notify, wfhStatus, setWfh, reload } = useStore();
  const [busy, run] = useBusy();
  const day = summary(me.id, today);
  const punches = dayPunches(me.id, today);
  const left = rules.requiredMinutes - day.minutes;
  const last = counted(punches).at(-1);
  const wfh = day.status === 'wfh';
  const wfhAsked = wfhStatus(me.id, today);
  const [confirming, runConfirm] = useBusy();
  const arrival = arrivals.find((a) => a.employeeId === me.id && a.review === 'waiting' && a.confirmBy > now);
  const state = dayTone(day);
  const [ready] = useReadiness();
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  // Only watch the position while this screen is open and punching is possible.
  const location = usePhoneLocation(focused && !wfh && !!office && phone === 'this');
  const check = office && location.state.kind === 'ready' ? checkManualPunch(location.state.fix, office) : null;

  /** A fresh reading at the moment of the tap, checked again by the server. */
  const punchHere = async () => {
    if (!office) return;
    const fix = await location.freshFix();
    if (!fix) return notify('Couldn’t get your location. Try again', true);
    const result = checkManualPunch(fix, office);
    if (!result.ok) return notify(explain(result, office), true);
    await punch(fix);
  };
  const status = day.isIn ? 'You’re in' : last ? `Out since ${formatTime(last.at)}` : 'Not punched in yet';

  return (
    <Screen top onRefresh={reload}>
      <PageTitle title={`Hi, ${me.name.split(' ')[0]}`} detail={formatLongDate(now)} />

      {arrival && phone === 'this' && (
        <Notice
          icon="check-circle"
          title="Confirm you’re at the office"
          detail={`Punched in automatically at ${formatTime(arrival.at)}. Confirm by ${formatTime(arrival.confirmBy)}, or your admin decides.`}
          action={<Button compact label="Confirm" busy={confirming} onPress={() => runConfirm(confirmArrival)} style={{ alignSelf: 'flex-start', marginTop: space.s }} />}
        />
      )}
      <PhoneNotice />
      {!wfh && office && phone === 'this' && <LocationNotice state={location.state} location={location} />}
      {office && phone === 'this' && autoPunchAvailable && ready && !isOn(ready) && (
        <Notice
          icon="zap"
          title={ready.status?.problem ? 'Automatic punching stopped' : 'Turn on automatic punching'}
          detail={ready.status?.problem ?? 'Get punched in and out without opening the app.'}
          action={<Button compact kind="secondary" label="Set up" onPress={() => router.push('/auto-punch')} style={{ alignSelf: 'flex-start', marginTop: space.s }} />}
        />
      )}

      <View style={{ gap: space.l, paddingVertical: space.s }}>
        <Ring progress={wfh ? 0 : day.minutes / rules.requiredMinutes} fill={tone[state].fill}>
          {wfh ? (
            <>
              <Icon name="home" size={34} tint={tone.wfh.text} />
              <T variant="heading" tint={tone.wfh.text} style={{ marginTop: space.s }}>Working from home</T>
              <T variant="small" soft>Approved by your admin</T>
            </>
          ) : (
            <>
              <T variant="small" tint={tone[state].text} style={{ fontFamily: font.medium }}>{status}</T>
              <T variant="display">{formatDuration(day.minutes)}</T>
              <T variant="small" soft>{left <= 0 ? 'Full day complete' : `${formatDuration(left)} ${state === 'short' ? 'short' : 'to go'}`}</T>
            </>
          )}
        </Ring>

        {/* Work from home has no punches or times on show. */}
        {!wfh && (
          <View style={{ gap: space.s + 2 }}>
            <Button
              label={day.isIn ? 'Punch out' : 'Punch in'}
              icon={day.isIn ? 'log-out' : 'log-in'}
              tone={state}
              busy={busy}
              disabled={!check?.ok || phone !== 'this'}
              onPress={() => run(punchHere)}
            />
            <T variant="small" soft center>
              {!office
                ? 'Your admin hasn’t set the office location yet.'
                : phone !== 'this'
                  ? 'You can’t punch from this phone yet.'
                : location.state.kind === 'checking'
                  ? 'Finding your location…'
                  : check && (check.ok ? `You’re at ${office.name}` : explain(check, office))}
            </T>
          </View>
        )}
      </View>

      <Group>
        <Row
          first
          title="Work from home today"
          detail={wfhAsked === 'pending' ? 'Waiting for your admin' : wfhAsked === 'rejected' ? 'Not approved by your admin' : undefined}
          right={
            <Switch
              accessibilityLabel="Work from home today"
              value={wfhAsked === 'pending' || wfh}
              onValueChange={(on) => void setWfh(today, on)}
              trackColor={{ false: '#C9D4D0', true: '#9DBDE8' }}
              thumbColor={wfhAsked === 'pending' || wfh ? color.wfh : '#FFFFFF'}
            />
          }
        />
        {!wfh && <Row title="First in" value={day.firstIn ? formatTime(day.firstIn) : '–'} />}
        {!wfh && <Row title="Full day at" value={day.firstIn ? formatTime(day.firstIn + rules.requiredMinutes * 60_000) : '–'} />}
        {!wfh && punches.length > 0 && (
          <Row
            title="Today’s activity"
            value={`${punches.length} ${punches.length === 1 ? 'punch' : 'punches'}`}
            onPress={() => router.push(`/day/${today}`)}
          />
        )}
      </Group>
    </Screen>
  );
}

function explain(check: PunchCheck, office: Office) {
  if (check.ok) return `You’re at ${office.name}`;
  if (check.reason === 'mocked') return 'A fake location app is on. Turn it off to punch.';
  if (check.reason === 'unclear') return 'Your location is unclear. Move near a window and wait a moment.';
  return `You’re ${formatDistance(check.distance)} from ${office.name}. Punching works within ${office.punchRadius} m.`;
}

type LocationNoticeProps = { state: LocationState; location: ReturnType<typeof usePhoneLocation> };

/** Explains why punching can't work yet, with the one action that fixes it. */
function LocationNotice({ state, location }: LocationNoticeProps) {
  const notice = {
    ask: { title: 'Allow location to punch', detail: 'PunchIn checks that you’re at the office. Choose “While using the app”.', label: 'Allow location', action: location.allow },
    blocked: { title: 'Location is blocked for PunchIn', detail: 'Allow it in your phone’s settings to punch.', label: 'Open settings', action: location.openSettings },
    off: { title: 'Location is off', detail: 'Turn on location on your phone to punch.', label: 'Turn on location', action: location.turnOn },
    failed: { title: 'Couldn’t get your location', detail: 'Check that location is on, then try again.', label: 'Try again', action: location.retry },
  }[state.kind as 'ask' | 'blocked' | 'off' | 'failed'];
  if (!notice) return null;
  return (
    <Notice
      icon="map-pin"
      title={notice.title}
      detail={notice.detail}
      action={<Button compact kind="secondary" label={notice.label} onPress={notice.action} style={{ alignSelf: 'flex-start', marginTop: space.s }} />}
    />
  );
}
