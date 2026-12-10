# Personal Deck

![Personal Deck on a tablet](docs/screenshot.png)

Turn a tablet or phone into a Stream Deck-style button panel for your Linux PC.
Tap a tile on the tablet and the PC opens a group of tabs, launches an app, takes a screenshot, locks the screen and more.
Press and hold a tile to see its open windows and close just the one you pick.

```
Tablet browser  --Wi-Fi-->  server.js on your PC  -->  opens links / runs your scripts
```

Everything personal lives in one file, `deck-server/config.json`, which is **not** part of this repository.

## Requirements
- Linux with an **X11** session (Linux Mint Cinnamon works well). Wayland is not supported for window features.
- Node.js 18 or newer
- Google Chrome (or set `browser` in the config)
- Optional tools: `sudo apt install wmctrl xdotool playerctl ffmpeg gnome-screenshot pulseaudio-utils x11-utils libnotify-bin`
  - `wmctrl` + `xdotool`: press-and-hold window lists, Close All, Restore Tabs, Show Desktop
  - `playerctl`: the now-playing controls on the top card

## Setup
You do **not** need to write any scripts to get started. The repository includes `config.example.json` (a demo layout) and a `scripts/` folder with ready-made system buttons.

```bash
# 1. Install the tools (Debian / Ubuntu / Linux Mint)
sudo apt install nodejs npm git wmctrl xdotool playerctl ffmpeg gnome-screenshot pulseaudio-utils x11-utils libnotify-bin

# 2. Get the code
git clone https://github.com/parthsh1309/PersonalDeck.git
cd PersonalDeck/deck-server
npm install

# 3. Create your own config
cp config.example.json config.json
```
Open `config.json` and set your own `pin` (6 or more characters). Then change the buttons to yours.

```bash
# 4. Start it
node server.js
```
It prints an address like `http://192.168.1.5:4000`. Open it on a tablet on the **same Wi-Fi**, enter the PIN once, and tap a tile.

If the page doesn't load on the tablet, allow it through the firewall:
```bash
sudo ufw allow from <tablet-ip> to any port 4000 proto tcp
```
Always run `node server.js` and `npm install` from inside the `deck-server` folder.

## Make it yours in 3 minutes
Everything below happens in `deck-server/config.json`. Save the file and restart the server (`Ctrl + C`, then `node server.js`). Nothing else needs editing.

**Add a button** to an existing section:
```json
{ "id": "reddit", "label": "Reddit", "icon": "chat", "url": "https://www.reddit.com" }
```

**Add a section** (it also gets its own tab):
```json
{
  "id": "study",
  "title": "Study",
  "icon": "book",
  "buttons": [
    { "id": "notes", "label": "Notes", "icon": "📝", "url": "https://keep.google.com" }
  ]
}
```

**Icons** can be any of these:
- a built-in name such as `"chart"` or `"code"` (the full list is at the top of `public/icons.js`, and you can add your own)
- an emoji, such as `"🔥"`
- an image: put the file in `deck-server/my-icons/` and write `"icon": "my-icons/logo.png"`

Every `id` must be unique and use only letters, numbers and dashes.

## Do I need to write scripts?
Only for things that are more than opening a website.

| You want to... | What to do |
|---|---|
| Open a website | Add a button with `"url"`. No script. |
| Open several sites together | Use `"urls": [...]` on a section's `workspace`. No script. |
| Use a built-in system action (screenshot, lock, sleep...) | The example config already uses the ready-made files in `scripts/`. |
| Open a desktop app or run your own commands | Write a small script, as below. |

Example: a button that opens VS Code.

1. Create `deck-server/scripts/vscode.sh`:
```bash
#!/bin/bash
setsid code >/dev/null 2>&1 &
```
2. Make it runnable once: `chmod +x scripts/vscode.sh`
3. Add the button to `config.json`:
```json
{ "id": "vscode", "label": "VS Code", "icon": "code", "script": "vscode.sh" }
```
4. Restart the server.

Scripts live in the folder named by `scriptsDir` in your config (default `scripts`). You can point it somewhere private, for example `"scriptsDir": "../my-scripts"`.

## Configuring buttons
Each section holds buttons. A button needs an `id`, a `label`, an `icon` and one action:

| Field | Meaning |
|---|---|
| `url` | Open this link in Chrome |
| `urls` | Open several links together in a new window (a "workspace") |
| `script` | Run a file from the scripts folder (`scriptsDir`, default `scripts/`) |
| `menu` | A list of `{id, label, url or script}` items shown in a popup |
| `match` | Text (regular expression) found in a page title, so press-and-hold can list that site's windows |
| `app` | Same, but matches the app's window class (for desktop apps) |
| `newWindow` | Open the link in its own window |
| `danger` / `confirm` | Red tile and/or an "are you sure?" question before it runs |
| `color`, `icon` | Looks. Icons are listed at the top of `public/index.html` |

Sections can set `workspace` (the "Open Workspace" button) and the top-level `quickAction` is the rocket button.
A section with `"layout": "power"` and `"group": "<id of another section>"` becomes the power bar under that section's tab.
See `config.example.json` for a working example.

The id `close-all` is special: press and hold it to get a checklist of windows to close.

## What may not work on your machine
- **Linux only, on an X11 session.** Press-and-hold window lists, Close All, Restore Tabs and Show Desktop don't work on Wayland. Check with `echo $XDG_SESSION_TYPE`.
- **Tested on Linux Mint Cinnamon.** The Lock and Focus Mode scripts use Cinnamon commands. On GNOME, KDE or others, edit `scripts/lock.sh` and `scripts/focus.sh`, or remove those buttons.
- **Chrome profile.** Links open in the Chrome profile named by `chromeProfile` (default `Default`). To find yours, open `chrome://version` and look at the last part of **Profile Path**. Use `browser` in the config to change the browser command.
- **Press-and-hold** finds a site's window by its tab title (the `match` field) and only sees the tab in front.

## Security: please read
- The server can **run programs and shut down your PC**. Use it only on a network you trust (home Wi-Fi), never expose it to the internet or forward its port.
- The PIN is sent over plain HTTP, so anyone watching the network could read it. Choose a PIN you don't use anywhere else.
- Wrong PINs are limited (10 tries per 10 minutes), but this is not strong security.
- Buttons can only run what is written in your own `config.json`. The page cannot send arbitrary commands.
- Keep `config.json` and your private scripts out of Git (the `.gitignore` already does this).

## Start automatically
On Linux Mint: **Startup Applications → Add → Custom command**, pointing at a small script that runs `node server.js` from the `deck-server` folder (use the full path to `node`).

## Licence
MIT, see `LICENSE`.
