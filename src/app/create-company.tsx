import { useState } from 'react';

import { Button, Field, PageTitle, Screen } from '@/components/ui';
import { useBusy, useStore } from '@/data/store';

export default function CreateCompany() {
  const { signedIn, createCompany } = useStore();
  const [busy, run] = useBusy();
  const [form, setForm] = useState({ company: '', name: '', email: '', password: '' });
  const [tried, setTried] = useState(false);
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));
  const errors = {
    company: form.company.trim().length < 2 ? 'Enter your company name' : null,
    name: form.name.trim().length < 2 ? 'Enter your full name' : null,
    email: !signedIn && !/^\S+@\S+\.\S+$/.test(form.email.trim()) ? 'Enter your work email, like name@company.com' : null,
    password: !signedIn && form.password.length < 8 ? 'Use at least 8 characters' : null,
  };
  const submit = () => {
    setTried(true);
    if (Object.values(errors).every((e) => !e)) void run(() => createCompany(form));
  };

  return (
    <Screen footer={<Button label="Create company" busy={busy} onPress={submit} />}>
      <PageTitle title="Set up your company" detail="You’ll be the admin." />
      <Field label="Company name" value={form.company} onChangeText={set('company')} error={tried ? errors.company : null} />
      <Field label="Your full name" value={form.name} onChangeText={set('name')} error={tried ? errors.name : null} autoComplete="name" />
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
