import { ClerkProvider } from '@clerk/nextjs'

// Clerk for the tools and the app only. It is NOT in the root layout: the website
// (app/(home) and app/(site), served on assetradigital.agency) runs without Clerk — sign-in lives on
// quantecode.com (a Clerk production instance is bound to one domain; the development instance
// production uses today runs a handshake redirect on a visitor's first request), so on the website
// it would only add redirects, its script and third-party cookies. Every layout that renders Clerk components or hooks
// wraps its tree in this: app/(app), app/(marketing), app/login, app/signup, app/qads, app/qscan, app/qgent.
// Server-side auth() keeps working everywhere through clerkMiddleware in proxy.ts.
export function QuanteClerk({ children }: { children: React.ReactNode }) {
  return (
    <ClerkProvider
      signInUrl="/login"
      signUpUrl="/signup"
      signInFallbackRedirectUrl="/dashboard"
      signUpFallbackRedirectUrl="/dashboard"
      afterSignOutUrl="/login"
      // Clerk would write the application's name from its dashboard into the title.
      localization={{ signIn: { start: { title: 'Sign in', subtitle: 'With Google or your e-mail' } }, signUp: { start: { title: 'Create your account', subtitle: 'With Google or your e-mail' } } }}
      // The cream look through the --q-* tokens (packages/ui/styles/app-tokens.css).
      appearance={{
        variables: {
          colorBackground: 'var(--q-s1)',
          colorText: 'var(--q-fg)',
          colorTextSecondary: 'var(--q-fg3)',
          colorPrimary: 'var(--q-acc)',
          colorTextOnPrimaryBackground: 'var(--q-acc-ink)',
          colorInputBackground: 'var(--q-s1)',
          colorInputText: 'var(--q-fg)',
          colorNeutral: 'var(--q-fg)',
          colorDanger: 'var(--q-danger-text)',
          colorSuccess: 'var(--q-ok-text)',
          borderRadius: '14px',
          fontFamily: 'var(--q-sans)',
          fontFamilyButtons: 'var(--q-sans)',
          fontSize: '15px',
        },
        elements: {
          cardBox: { border: '2px solid var(--q-edge)', borderRadius: '26px', boxShadow: 'var(--q-lift)' },
          card: { background: 'var(--q-s1)', border: '0', boxShadow: 'none', borderRadius: '0' },
          userButtonPopoverCard: { border: '2px solid var(--q-edge)', borderRadius: '20px', boxShadow: 'var(--q-lift)' },
          // Our own mark stands on the page; a logo uploaded in the Clerk dashboard would be a second one.
          logoBox: { display: 'none' },
          headerTitle: { color: 'var(--q-fg)', fontFamily: 'var(--q-disp)', fontWeight: '480', fontSize: '30px', lineHeight: '1.1', letterSpacing: '-.03em' },
          headerSubtitle: { color: 'var(--q-fg3)' },
          socialButtonsBlockButton: { background: 'var(--q-s1)', border: '2px solid var(--q-edge) !important', boxShadow: 'none !important', color: 'var(--q-fg)', borderRadius: '99px', minHeight: '46px', '&:hover': { background: 'var(--q-yellow)' } },
          socialButtonsBlockButtonText: { fontWeight: '600' },
          socialButtonsIconButton: { minHeight: '46px', border: '2px solid var(--q-edge) !important', boxShadow: 'none !important', borderRadius: '99px', '&:hover': { background: 'var(--q-yellow)' } },
          formFieldInput: { background: 'var(--q-s1)', border: '2px solid var(--q-edge) !important', boxShadow: 'none !important', color: 'var(--q-fg)', borderRadius: '14px', minHeight: '48px', fontSize: '16px', '&::placeholder': { color: 'var(--q-fg4)' } },
          // Clerk derives these greys from the variables with colour math, which CSS variables
          // defeat — so each text element gets its token explicitly.
          formFieldLabel: { color: 'var(--q-fg)', fontWeight: '600' },
          formFieldHintText: { color: 'var(--q-fg3)' },
          formFieldInfoText: { color: 'var(--q-fg3)' },
          formFieldErrorText: { color: 'var(--q-danger-text)' },
          formFieldAction: { color: 'var(--q-acc-text)' },
          formResendCodeLink: { color: 'var(--q-acc-text)' },
          otpCodeFieldInput: { color: 'var(--q-fg)', borderColor: 'var(--q-edge)' },
          alternativeMethodsBlockButton: { color: 'var(--q-fg)', border: '2px solid var(--q-edge) !important', boxShadow: 'none !important', borderRadius: '99px' },
          headerBackLink: { color: 'var(--q-acc-text)' },
          alertText: { color: 'var(--q-fg)' },
          footer: { background: 'var(--q-s2)' },
          footerActionText: { color: 'var(--q-fg3)' },
          footerActionLink: { color: 'var(--q-acc-text)', fontWeight: '600' },
          identityPreviewText: { color: 'var(--q-fg3)' },
          identityPreviewEditButton: { color: 'var(--q-acc-text)' },
          formButtonPrimary: { background: 'var(--q-acc) !important', color: 'var(--q-acc-ink)', border: '2px solid var(--q-edge) !important', boxShadow: 'var(--q-lift-s) !important', borderRadius: '99px', minHeight: '48px', fontSize: '16px', fontWeight: '600', '&:hover': { background: 'var(--q-acc-hover)' } },
          dividerLine: { background: 'var(--q-line2)' },
          dividerText: { color: 'var(--q-fg4)' },
        },
      }}
    >
      {children}
    </ClerkProvider>
  )
}
