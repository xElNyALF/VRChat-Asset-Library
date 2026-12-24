# VRChat Asset Library — Download Folder Fix 17

## Corrected behavior

- ZIP archives are extracted into the dedicated per-asset/per-base installation directory.
- The complete extracted directory tree is preserved: all files and nested folders remain in place.
- The app no longer chooses one detected model file and treats that single file as the installed download.
- The downloaded ZIP is registered as the managed original in the internal library store; this is a separate copy, so the user's extracted installation folder remains complete.
- The temporary download and extraction archive are removed only after registration succeeds. On extraction/registration failure, the archive is retained for recovery.
- Non-ZIP downloads retain the previous single-file installation behavior.

## Verification status

Static source inspection and TypeScript syntax transpilation are required before release. A real Windows extraction test with a representative multi-folder ZIP is still required; do not treat this package as runtime-verified until that test passes.
