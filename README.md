# Yard Browser

A fast, secure desktop browser for Caribbean small businesses, with an AI assistant planned.
Built on Chromium through Electron, so every website works.

## What works in this version (0.2.0)

- Tabs in the title bar, address bar, back / forward / reload, and a left sidebar: Home, History, Bookmarks, Downloads, Extensions (coming soon), Settings
- Zoom controls in the toolbar (− / % / +), Ctrl+wheel, Ctrl +/−/0; remembered per site, plus a default page size in Settings
- Small sidebar option (icons only) via the arrow at the bottom of the sidebar or Settings
- Saves passwords when you sign in and fills them next time; a Passwords page to see, copy or remove them. Passwords are encrypted with the operating system's protection (Windows DPAPI, macOS Keychain) and only offered on secure (https) sites
- Import from Chrome, Edge or Brave: bookmarks and history in one click, passwords from Chrome's "Export passwords" file
- Asks before a site uses your camera, microphone, location or notifications, remembers the answer per site (Settings → Site permissions to reset), and only secure sites can ask
- Screen sharing for video meetings, with a picker for the whole screen or one window
- AI assistant with your own key (Gemini, ChatGPT or Claude): a side panel (sidebar ✨ or Ctrl+Shift+A) to summarise the page you're on, write Instagram captions and customer replies, or ask anything; also the ✨ in the new-tab search box, or start the address bar with `?`. Keys are encrypted with the operating system's protection and only used in the main process; page text is sent only when you ask about a page
- Light and dark themes (toggle at the bottom of the sidebar)
- New-tab page with a Caribbean sunset, clock, weather (Open-Meteo, can be turned off) and business shortcuts
- Bookmarks (star button or Ctrl+D), optional bookmarks bar, history (Ctrl+H) and downloads (Ctrl+J)
- Settings for theme, search engine (Brave, Google, DuckDuckGo, Bing), weather city and bookmarks bar
- Built-in ad and tracker blocking (a starter list of well-known ad networks)
- Search through Brave Search by default for anything typed that is not an address
- Keyboard shortcuts: Ctrl+T, Ctrl+W, Ctrl+L, Ctrl+R / F5, Alt+Left / Alt+Right, Ctrl+Tab, Ctrl+1-9, F12
- Automatic updates from GitHub Releases

## Known limits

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
