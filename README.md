# Yard Browser

A fast, secure desktop browser for Caribbean small businesses, with an AI assistant planned.
Built on Chromium through Electron, so every website works.

## What works in this version (0.1.0)

- Tabs, address bar, back / forward / reload, new-tab page with business shortcuts
- Bookmarks bar (star button or Ctrl+D; right-click a bookmark to remove it) and history (Ctrl+H)
- Built-in ad and tracker blocking (a starter list of well-known ad networks)
- Search through Brave Search for anything typed that is not an address
- Keyboard shortcuts: Ctrl+T, Ctrl+W, Ctrl+L, Ctrl+R / F5, Alt+Left / Alt+Right, Ctrl+Tab, Ctrl+1-9, F12
- Automatic updates from GitHub Releases

## Known limits

- Websites cannot yet use the camera, microphone, location or notifications (a permission prompt is planned).
- Not signed yet, so Windows shows a "Windows protected your PC" screen: choose *More info*, then *Run anyway*.
- No Chrome import, AI search or sidebar yet. These come in the next phases.

## Run it

```
npm install
npm start
```

## Build installers

Every push to `main` builds Windows and Mac installers (see Actions, Artifacts).
Bumping `version` in `package.json` and pushing also publishes them to GitHub Releases.
To build locally: `npm run dist`.

## Tests

```
npm test
```
