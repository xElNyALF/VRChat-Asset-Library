# UnityPackage Intelligent Import — Update 30

## What changed

- Added a third import path: **UnityPackage inteligente** next to Manual and Por WEB.
- Added a safe `.unitypackage` inspection step. The importer reads the gzip/TAR container and records `pathname` entries, extension/folder summaries, small `.meta` text, small text-serialized Unity asset payloads, and bounded README/manifest/documentation snippets.
- Added optional Gemini classification to suggest logical catalog entries (asset or avatar base), categories, creators only when supported by evidence, compatible avatar bases, and technical requirements.
- Added a review screen where the administrator can edit candidates, select existing bases, associate assets with bases detected in the same package, exclude false positives, and add manual candidates.
- Supports a single asset associated with multiple avatar bases. When a package contains new bases and assets, selected bases are created first and then assets are linked to the resulting base IDs.
- Saves the original `.unitypackage` into managed local storage and links it to each created catalog record. The original file is deduplicated by the storage SHA-256 object store.
- Added best-effort rollback of catalog records if a later write or file-link operation in the batch fails.

## Safety and scope

- The package content is never executed and is not imported into an open Unity project by this feature.
- Binary model, texture, and other binary payloads are not sent to Gemini. Gemini receives bounded path lists, file-type/folder summaries, and selected small text metadata/documentation snippets only.
- The inspector does not extract the package to disk. It parses the container in memory with limits of 300 MB compressed, 900 MB decompressed, 40,000 TAR entries, and 36,000 characters of text evidence.
- AI compatibility and requirements are suggestions, not proof. The administrator must review the evidence and base associations before saving.
- This feature creates library records and stores the original UnityPackage as a linked local file. It does not install the contents into Unity or guarantee that every file inside the package represents a separate catalog item.
- Requires administrator mode to use the import flow. Gemini analysis additionally requires a configured Gemini API key; manual review remains available without Gemini.

## Validation performed

See `UPDATE-30-TEST-REPORT.md` for the exact checks and remaining limitations.
