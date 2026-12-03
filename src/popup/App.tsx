import { getRemainingSeconds } from '@web-authenticator/core/crypto/totp';

export const App = () => {
  return (
    <main style={{ width: 320, padding: 16 }}>
      <p>Web Authenticator</p>
      <p>{getRemainingSeconds()}s</p>
    </main>
  );
};
