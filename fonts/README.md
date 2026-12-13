# Fonts

Self-hosted so pages don't wait on Google's servers (faster first paint, no third-party requests).

- `inter-latin-var.woff2`: Inter, variable weight 400 to 700, latin subset
- `poppins-latin-600/700/800.woff2`: Poppins SemiBold, Bold and ExtraBold, latin subset

Both are from Google Fonts under the SIL Open Font License 1.1, which allows self-hosting.
The `@font-face` rules are at the top of `/styles.css`. To change a font, add the new file
under a new name (files here are cached for a year) and update those rules and the
`<link rel="preload">` lines in each page's `<head>`.
