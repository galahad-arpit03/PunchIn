import { Share } from 'react-native';

import { useStore } from '@/data/store';

export function useShareCode() {
  const { company, notify } = useStore();
  return async () => {
    try {
      await Share.share({ message: `Join ${company.name} on PunchIn with the code ${company.code}` });
    } catch {
      notify(`Couldn’t open sharing. The code is ${company.code}`);
    }
  };
}
