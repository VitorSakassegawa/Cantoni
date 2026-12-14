# Security

## Reporting a vulnerability

Please do not open a public issue. Use GitHub's private reporting instead:
**Security → Report a vulnerability** on this repository.

Include what you found, how to reproduce it and what an attacker could do with
it. You should get a first answer within 5 business days.

## Scope

The portal (`cantonies.com.br`), its API routes, the database policies under
`supabase/migrations` and the build pipeline.

## Handling secrets

- Real values never go into the repository. `.env.example` lists the variable
  names only.
- A secret that was committed, pasted into a ticket or shared in a chat is
  considered leaked: revoke and replace it, do not just delete the message.
