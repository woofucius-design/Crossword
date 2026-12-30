import { useApp } from '@/stores/AppStore';
import { useAccount } from './AccountProvider';
import { recallAge } from './age';
import { accountsAvailable } from './config';

/** Whether to show the way to log in: they aren't, and could be. Not while we are still
 *  finding out, and never to someone too young for an account. */
export function useGuest(): boolean {
  const { status } = useAccount();
  const { hydrated } = useApp();
  return accountsAvailable && hydrated && status === 'out' && recallAge() !== 'young';
}
