import { Button, Notice, type IconName } from '@/components/ui';
import { useBusy, useStore } from '@/data/store';
import { space } from '@/lib/theme';

/** Says whether this phone can punch, with the one action that fixes it. Shows nothing when all is well. */
export function PhoneNotice() {
  const { me, phone, phones, setUpPhone } = useStore();
  const [busy, run] = useBusy();
  const mine = phones.filter((p) => p.memberId === me.id);
  const active = mine.find((p) => p.status === 'active');
  const asked = mine.find((p) => p.status === 'pending');

  const notices: Record<typeof phone, { icon?: IconName; title: string; detail: string; label?: string } | null> = {
    unsupported: { title: 'Punching needs the Android app', detail: 'You can still see your attendance here.' },
    none: {
      title: 'Set up this phone for punching',
      detail: 'You’ll punch with your fingerprint or face. After this, only this phone can punch for you, and changing it needs your admin.',
      label: 'Set up this phone',
    },
    this: asked
      ? {
          icon: 'alert-triangle',
          title: 'Another phone asked to punch for you',
          detail: `${asked.label} is waiting for your admin. If that wasn’t you, change your password and tell your admin.`,
        }
      : null,
    waiting: {
      icon: 'clock',
      title: 'Waiting for your admin',
      detail: 'You can punch from this phone once your admin approves it.',
    },
    other: {
      title: 'This isn’t your registered phone',
      detail: active ? `Punch from your ${active.label}, or ask your admin to move to this phone.` : 'Another phone is waiting for your admin. Ask for this one instead?',
      label: 'Request phone change',
    },
    again: {
      title: 'Set up this phone again',
      detail: 'Your fingerprint, face or PIN settings changed, so your admin needs to approve this phone again.',
      label: 'Set up again',
    },
  };
  const notice = notices[phone];
  if (!notice) return null;
  return (
    <Notice
      icon={notice.icon ?? 'smartphone'}
      title={notice.title}
      detail={notice.detail}
      action={notice.label && (
        <Button compact kind="secondary" label={notice.label} busy={busy} onPress={() => run(setUpPhone)} style={{ alignSelf: 'flex-start', marginTop: space.s }} />
      )}
    />
  );
}
