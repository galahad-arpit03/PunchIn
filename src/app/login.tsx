import { useState } from 'react';
import { View } from 'react-native';

import { LogoMark } from '@/components/logo';
import { Button, Field, PageTitle, Screen } from '@/components/ui';
import { useBusy, useStore } from '@/data/store';
import { space } from '@/lib/theme';

export default function Login() {
  const { logIn } = useStore();
  const [busy, run] = useBusy();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [tried, setTried] = useState(false);
  const emailError = !/^\S+@\S+\.\S+$/.test(email.trim()) ? 'Enter your work email, like name@company.com' : null;
  const passwordError = !password ? 'Enter your password' : null;

  const submit = () => {
    setTried(true);
    if (!emailError && !passwordError) void run(() => logIn(email, password));
  };

  return (
    <Screen>
      <View style={{ gap: space.m }}>
        <LogoMark size={56} />
        <PageTitle title="Log in to PunchIn" />
      </View>
      <Field label="Work email" value={email} onChangeText={setEmail} error={tried ? emailError : null}
        autoCapitalize="none" autoComplete="email" keyboardType="email-address" />
      <Field label="Password" value={password} onChangeText={setPassword} error={tried ? passwordError : null}
        secureTextEntry autoComplete="current-password" onSubmitEditing={submit} />
      <Button label="Log in" busy={busy} onPress={submit} />
    </Screen>
  );
}
