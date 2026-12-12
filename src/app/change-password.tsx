import { router } from 'expo-router';
import { useState } from 'react';

import { Button, Field, PageTitle, Screen } from '@/components/ui';
import { useBusy, useStore } from '@/data/store';

export default function ChangePassword() {
  const { changePassword } = useStore();
  const [busy, run] = useBusy();
  const [form, setForm] = useState({ password: '', again: '' });
  const [tried, setTried] = useState(false);
  const errors = {
    password: form.password.length < 8 ? 'Use at least 8 characters' : null,
    again: form.again !== form.password ? 'The two passwords don’t match' : null,
  };

  const save = async () => {
    setTried(true);
    if (errors.password || errors.again) return;
    if (await run(() => changePassword(form.password))) router.back();
  };

  return (
    <Screen footer={<Button label="Save new password" busy={busy} onPress={save} />}>
      <PageTitle title="Change password" detail="You’ll stay logged in on this phone." />
      <Field
        label="New password" value={form.password} onChangeText={(password) => setForm((f) => ({ ...f, password }))}
        error={tried ? errors.password : null} hint="At least 8 characters" secureTextEntry autoComplete="new-password"
      />
      <Field
        label="Type it again" value={form.again} onChangeText={(again) => setForm((f) => ({ ...f, again }))}
        error={tried ? errors.again : null} secureTextEntry autoComplete="new-password" onSubmitEditing={save}
      />
    </Screen>
  );
}
