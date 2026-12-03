# Two-factor authentication

SkillBridge uses six-digit TOTP codes from standard authenticator apps. Setup displays a manual key and an `otpauth://` link. Enabling 2FA also creates ten one-time recovery codes. Password and OAuth sign-ins both require the second factor once enabled. OAuth challenges use a short-lived, HTTP-only cookie so the secret challenge token never appears in the sign-in URL.

## Server configuration

Set `TWO_FACTOR_ENCRYPTION_KEY` in the server environment before users enable 2FA. It must be a base64-encoded 32-byte key. Generate one with:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

Store it as a secret in Render and in the local server `.env` when developing. Never commit the generated value. Keep it stable: the database stores authenticator secrets encrypted with this key, so changing the key makes existing secrets unreadable.

Apply the `20261203130000_add_two_factor_authentication` Prisma migration before enabling the feature. The migration creates the encrypted secret, recovery-code, and short-lived sign-in-challenge tables.

## Account behavior

- Users confirm their current password to begin setup and to disable 2FA.
- Setup keys expire after ten minutes. Login challenges expire after five minutes.
- TOTP codes are single-use per time step. Recovery codes are stored hashed and can each be used once.
- Recovery codes are returned only when 2FA is enabled; users should save them immediately.
- OAuth-only accounts need a password before enabling or disabling 2FA.
