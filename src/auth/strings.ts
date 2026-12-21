// Auth strings resolved through the i18n catalog (src/i18n/locales). Getters so the active
// locale is read at render time.
import { t } from '../i18n';
import type { AuthErrorCode } from './authCommands';

export const strings = {
  get appName() { return t('app.title'); },
  get emailLabel() { return t('auth.email'); },
  get passwordLabel() { return t('auth.password'); },
  get signIn() { return t('auth.signIn'); },
  get register() { return t('auth.register'); },
  get switchToRegister() { return t('auth.switchToRegister'); },
  get switchToSignIn() { return t('auth.switchToSignIn'); },
  get working() { return t('auth.working'); },
  get signOut() { return t('auth.signOut'); },
  get loadingPortfolio() { return t('auth.loadingPortfolio'); },
  get portfolioError() { return t('auth.portfolioError'); },
  get retry() { return t('auth.retry'); },
  get landed() { return t('rentals.empty'); },
  error: (code: AuthErrorCode) => t(`auth.error.${code}`),
};
