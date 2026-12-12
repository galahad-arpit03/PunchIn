import { useState } from 'react';

import { Button, Field, PageTitle, Screen } from '@/components/ui';
import { useBusy, useStore } from '@/data/store';

export default function Join() {
  const { signedIn, joinCompany } = useStore();
  const [busy, run] = useBusy();
  const [form, setForm] = useState({ code: '', name: '', title: '', email: '', password: '' });
  const [tried, setTried] = useState(false);
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));
  const errors = {
    code: form.code.trim().length < 4 ? 'Enter the code your admin gave you' : null,
    name: form.name.trim().length < 2 ? 'Enter your full name' : null,
    // Someone already logged in has an account, so only their details are needed.
    email: !signedIn && !/^\S+@\S+\.\S+$/.test(form.email.trim()) ? 'Enter your work email, like name@company.com' : null,
    password: !signedIn && form.password.length < 8 ? 'Use at least 8 characters' : null,
  };
  const submit = () => {
    setTried(true);
    if (Object.values(errors).every((e) => !e)) void run(() => joinCompany(form));
  };

  return (
    <Screen footer={<Button label="Send join request" busy={busy} onPress={submit} />}>
      <PageTitle title="Join your company" detail="Your admin will approve the request." />
      <Field label="Company code" value={form.code} onChangeText={set('code')} error={tried ? errors.code : null}
        autoCapitalize="characters" autoCorrect={false} placeholder="ABCD-2345" />
      <Field label="Full name" value={form.name} onChangeText={set('name')} error={tried ? errors.name : null} autoComplete="name" />
      <Field label="Job title" value={form.title} onChangeText={set('title')} hint="Optional" maxLength={80} />
      {!signedIn && (
        <>
          <Field label="Work email" value={form.email} onChangeText={set('email')} error={tried ? errors.email : null}
            autoCapitalize="none" autoComplete="email" keyboardType="email-address" />
          <Field label="Password" value={form.password} onChangeText={set('password')} error={tried ? errors.password : null}
            hint="At least 8 characters" secureTextEntry autoComplete="new-password" />
        </>
      )}
    </Screen>
  );
}
