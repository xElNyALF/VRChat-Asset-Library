# Update 19 — Promote single folder from ZIP

When a downloaded ZIP contains exactly one top-level directory and no sibling files, the app now promotes that directory directly into the configured download root. This avoids an unnecessary `AssetName/FolderName/` nesting level. The completed archive is registered in managed storage and the temporary downloaded ZIP is deleted only after successful registration. Multi-entry archives retain their original extracted structure. Failed extraction/registration retains a recoverable archive.

The download history destination points to the promoted folder.
