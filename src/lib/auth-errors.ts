// Sign-in errors travel as fixed codes in `/auth/signin?error=<code>`; only known codes are shown.
export const SIGN_IN_ERRORS = {
  oauth_failed: "Logowanie przez Google nie powiodło się. Spróbuj ponownie.",
  unavailable: "Logowanie jest chwilowo niedostępne.",
  invalid_credentials: "Nieprawidłowy e-mail lub hasło.",
  signup_failed: "Nie udało się utworzyć konta.",
} as const;

export type SignInErrorCode = keyof typeof SIGN_IN_ERRORS;

export function signInErrorPath(code: SignInErrorCode): string {
  return `/auth/signin?error=${code}`;
}

export function signInErrorMessage(code: string | null): string | null {
  return code && Object.hasOwn(SIGN_IN_ERRORS, code) ? SIGN_IN_ERRORS[code as SignInErrorCode] : null;
}
