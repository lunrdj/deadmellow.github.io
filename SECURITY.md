# Security Policy

This repository is the static website for deadmellow (https://deadmellow.com), served by GitHub Pages.

## Reporting a vulnerability

Please report security issues privately using GitHub's
[private vulnerability reporting](../../security/advisories/new)
(the **Security** tab → **Report a vulnerability**). Please don't open a public issue.

Expect an acknowledgement within a week. Only the current `main` branch is supported.

## Notes for maintainers

- The site is static: no server-side code, no secrets. Never commit API keys or passwords.
- All scripts, styles and fonts are self-hosted; the Content-Security-Policy in `index.html`
  allows only this site, the SoundCloud player and Formspree (the booking form).
  If you add a third-party embed or script, update that policy.
- Keep inline `<script>` and `style=""` out of the HTML; the policy blocks them.
