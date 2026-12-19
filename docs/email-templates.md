# TSOMA email templates

Sign-up, password-reset and other account emails are sent by Supabase Auth, and their text is
edited in the Supabase dashboard (Authentication, Email Templates). They are **not** stored in
this repository, so the rebrand does not change them until the text below is pasted in.
Sender name, sender address and domain are not changed here.

Subjects and bodies use Supabase's template variables. Keep them exactly as written.

## Confirm sign-up

Subject: `Confirm your TSOMA account`

```html
<h2>Welcome to TSOMA</h2>
<p>Confirm your email address to finish creating your account.</p>
<p><a href="{{ .ConfirmationURL }}">Confirm email address</a></p>
<p>If you did not create a TSOMA account, you can ignore this email.</p>
```

## Reset password

Subject: `Reset your TSOMA password`

```html
<h2>Reset your password</h2>
<p>We received a request to reset the password for your TSOMA account.</p>
<p><a href="{{ .ConfirmationURL }}">Choose a new password</a></p>
<p>If you did not ask for this, you can ignore this email. Your password stays the same.</p>
```

## Magic link

Subject: `Your TSOMA sign-in link`

```html
<h2>Sign in to TSOMA</h2>
<p><a href="{{ .ConfirmationURL }}">Sign in</a></p>
<p>This link works once. If you did not request it, you can ignore this email.</p>
```

## Change email address

Subject: `Confirm your new email address for TSOMA`

```html
<h2>Confirm your new email address</h2>
<p>Confirm that you want to use this address for your TSOMA account.</p>
<p><a href="{{ .ConfirmationURL }}">Confirm new email address</a></p>
```

## Invite

Subject: `You have been invited to TSOMA`

```html
<h2>You have been invited to TSOMA</h2>
<p><a href="{{ .ConfirmationURL }}">Accept the invitation</a></p>
```

## Billing emails

Payment receipts and subscription notices are sent by Dodo Payments under its own branding.
The product name shown there comes from the product names configured in the Dodo dashboard
(the plan names), which this repository does not control.
