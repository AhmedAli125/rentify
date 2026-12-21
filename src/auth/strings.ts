// Externalised strings for the auth flow. Plain keyed object so ticket 02's localisation
// layer can lift it in unchanged (swap the export for a lookup). No literals in components.
export const strings = {
  appName: 'Rentify',
  emailLabel: 'Email',
  passwordLabel: 'Password',
  signIn: 'Sign in',
  register: 'Create account',
  switchToRegister: 'New here? Create an account',
  switchToSignIn: 'Already have an account? Sign in',
  working: 'Please wait...',
  signOut: 'Sign out',
  loadingPortfolio: 'Opening your portfolio...',
  portfolioError: 'Could not open your portfolio. Check your connection and try again.',
  retry: 'Retry',
  landed: 'Your portfolio is ready. Nothing here yet.',
  errors: {
    'invalid-credentials': 'Email or password is incorrect.',
    'email-in-use': 'An account with this email already exists.',
    'weak-password': 'Password must be at least 6 characters.',
    'invalid-email': 'Enter a valid email address.',
    network: 'No connection. Sign in needs the internet.',
    unknown: 'Something went wrong. Try again.',
  },
} as const;
