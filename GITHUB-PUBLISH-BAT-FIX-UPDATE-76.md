# UPDATE-76 — Git identity fix for GitHub publishing

The publishing script now checks whether this repository already has a local Git author identity. If either `user.name` or `user.email` is missing, it configures only the missing value locally for this repository:

- `user.name`: `xElNyALF`
- `user.email`: `185184716+xElNyALF@users.noreply.github.com`

Existing local values are preserved. The script does not change global Git configuration.

The `LF will be replaced by CRLF` messages shown by Git on Windows are line-ending notices, not errors. The previous failure was `Author identity unknown`, which this update addresses.
