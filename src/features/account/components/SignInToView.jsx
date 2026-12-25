import { Notice } from '@/components/common/states';
import { AuthPanel } from '@/features/account/components/AuthForms';

/** Shown on a booking page to signed-out visitors: the server only returns a booking to the account that made it. */
export function SignInToView({ what }) {
  return (
    <div className="space-y-4">
      <Notice title={`Sign in to see this ${what}`}>Bookings are kept in the account that made them.</Notice>
      <AuthPanel />
    </div>
  );
}
