import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { GoogleLogin, GoogleOAuthProvider, type CredentialResponse } from '@react-oauth/google';

const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() ?? '';

type GoogleIdentity = {
  idToken: string | null;
  configured: boolean;
  error: string | null;
  acceptCredential: (response: CredentialResponse) => void;
  signOut: () => void;
  setSignInError: (message: string) => void;
};

const AuthContext = createContext<GoogleIdentity | null>(null);

export function GoogleIdentityProvider({ children }: { children: ReactNode }) {
  const [idToken, setIdToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const context = useMemo<GoogleIdentity>(() => ({
    idToken,
    configured: Boolean(googleClientId),
    error,
    acceptCredential: (response) => {
      if (!response.credential) {
        setError('Google did not return a sign-in credential. Please try again.');
        return;
      }
      setError(null);
      setIdToken(response.credential);
    },
    signOut: () => {
      setIdToken(null);
      setError(null);
    },
    setSignInError: (message) => setError(message),
  }), [idToken, error]);

  const app = googleClientId
    ? <GoogleOAuthProvider clientId={googleClientId}>{children}</GoogleOAuthProvider>
    : children;

  return <AuthContext.Provider value={context}>{app}</AuthContext.Provider>;
}

export function useGoogleIdentity(): GoogleIdentity {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useGoogleIdentity must be used inside GoogleIdentityProvider.');
  return context;
}

export function GoogleAccountControl({ compact = false }: { compact?: boolean }) {
  const auth = useGoogleIdentity();
  if (!auth.configured) return null;

  return (
    <div className={`google-account-control${compact ? ' is-compact' : ''}`}>
      {auth.idToken ? (
        <button type="button" className="google-signout" onClick={auth.signOut}>Sign out</button>
      ) : (
        <GoogleLogin
          onSuccess={auth.acceptCredential}
          onError={() => auth.setSignInError('Google sign-in could not be completed. Please try again.')}
          size="large"
          shape="rectangular"
          text="signin_with"
          theme="outline"
        />
      )}
      {auth.error && <span className="google-signin-error" role="alert">{auth.error}</span>}
    </div>
  );
}
