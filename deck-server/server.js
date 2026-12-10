// Personal Deck server: turns a tablet web page into a button panel for your Linux PC.
// Everything personal (buttons, links, PIN) lives in config.json, not in this file.

const express = require('express');
const { execFile, spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');

// ---------- Load and check the config ----------
const configPath = process.env.DECK_CONFIG || path.join(__dirname, 'config.json');
if (!fs.existsSync(configPath)) {
  console.error('config.json not found. Copy config.example.json to config.json, then edit it.');
  process.exit(1);
}
let config;
try {
  config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
} catch (error) {
  console.error('config.json is not valid JSON: ' + error.message);
  process.exit(1);
}

const PIN = String(config.pin || '');
if (PIN.length < 6 || PIN === 'change-me') {
  console.error('Set a "pin" of at least 6 characters in config.json (it cannot be "change-me").');
  process.exit(1);
}

const scriptsDir = path.resolve(path.dirname(configPath), config.scriptsDir || 'scripts');
const browser = config.browser || 'google-chrome';
const profile = config.chromeProfile || 'Default';

const actions = {};   // id -> what to do when the button is pressed
const matchers = {};  // id -> how to find that button's open windows
const sections = Array.isArray(config.sections) ? config.sections : [];

function toRegExp(text, label) {
  try {
    return new RegExp(text, 'i');
  } catch {
    console.error(`Bad pattern "${text}" for ${label}`);
    process.exit(1);
  }
}

// Remember a button (or workspace, or menu item) as something the server may run
function register(item) {
  if (!item || !item.id) return;
  if (actions[item.id]) return; // same id used twice: the first one wins
  if (item.url || item.urls) {
    const list = item.urls || [item.url];
    if (!list.every((u) => /^https?:\/\//i.test(u))) {
      console.error(`Button "${item.id}": links must start with http:// or https://`);
      process.exit(1);
    }
    actions[item.id] = { urls: list, newWindow: Boolean(item.newWindow || item.urls) };
  } else if (item.script) {
    const full = path.resolve(scriptsDir, item.script);
    if (!full.startsWith(scriptsDir + path.sep)) {
      console.error(`Button "${item.id}": script must be inside the scripts folder`);
      process.exit(1);
    }
    if (!fs.existsSync(full)) console.warn(`Warning: ${full} does not exist yet (button "${item.id}")`);
    actions[item.id] = { script: full };
  } else {
    if (!item.menu) console.warn(`Warning: button "${item.id}" has no url or script`);
    return;
  }
  // Optional: how press-and-hold finds this button's windows
  if (item.match) matchers[item.id] = { app: /chrom/i, title: toRegExp(item.match, item.id) };
  else if (item.app) matchers[item.id] = { app: toRegExp(item.app, item.id) };
}

sections.forEach((section) => {
  if (section.workspace) register(section.workspace);
  (section.buttons || []).forEach((button) => {
    register(button);
    (button.menu || []).forEach(register);
  });
});
if (config.quickAction && !actions[config.quickAction]) {
  console.warn(`Warning: quickAction "${config.quickAction}" is not a known button`);
}

// ---------- App and PIN check ----------
const app = express();
app.disable('x-powered-by');
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/my-icons', express.static(path.join(__dirname, 'my-icons'))); // your own icon images

const failures = new Map(); // ip -> { count, since }
function auth(req, res, next) {
  const now = Date.now();
  let record = failures.get(req.ip);
  if (!record || now - record.since > 10 * 60 * 1000) record = { count: 0, since: now };
  failures.set(req.ip, record);
  if (record.count >= 10) return res.sendStatus(429); // too many wrong PINs, wait 10 minutes

  const given = Buffer.from(String(req.get('x-deck-pin') || ''));
  const real = Buffer.from(PIN);
  if (given.length !== real.length || !crypto.timingSafeEqual(given, real)) {
    record.count += 1;
    return res.sendStatus(401);
  }
  next();
}
app.use(['/config', '/run', '/media', '/windows', '/allwindows'], auth);

// The page asks for this to build its buttons. It never includes the PIN or file paths.
app.get('/config', (req, res) => {
  const pick = (b) => ({
    id: b.id, label: b.label, icon: b.icon, color: b.color,
    danger: Boolean(b.danger), confirm: b.confirm,
    menuTitle: b.menuTitle,
    menu: (b.menu || []).map((m) => ({ id: m.id, label: m.label })),
  });
  res.json({
    title: config.title, subtitle: config.subtitle,
    name: config.name, tagline: config.tagline,
    quickAction: config.quickAction,
    sections: sections.map((s) => ({
      id: s.id, title: s.title, tab: s.tab, icon: s.icon, color: s.color,
      layout: s.layout, group: s.group,
      workspace: s.workspace ? { id: s.workspace.id } : undefined,
      buttons: (s.buttons || []).map(pick),
    })),
  });
});

// ---------- Run a button ----------
app.post('/run/:name', (req, res) => {
  const action = Object.hasOwn(actions, req.params.name) && actions[req.params.name];
  if (!action) return res.sendStatus(404);

  if (action.script) {
    return execFile(action.script, (error) => {
      if (error) {
        console.log(error.message);
        return res.sendStatus(500);
      }
      res.send('ok');
    });
  }

  const args = [`--profile-directory=${profile}`];
  if (action.newWindow) args.push('--new-window');
  const child = spawn(browser, [...args, ...action.urls], { detached: true, stdio: 'ignore' });
  child.on('error', (error) => {
    console.log(error.message);
    res.sendStatus(500);
  });
  child.on('spawn', () => {
    child.unref();
    res.send('ok');
  });
});

// ---------- Media controls (needs playerctl) ----------
function getPlayer(done) {
  const format = '{{playerInstance}}\t{{status}}\t{{title}}';
  execFile('playerctl', ['-a', 'metadata', '--format', format], (error, output = '') => {
    const players = output.split('\n').filter(Boolean).map((line) => {
      const [id, status, title] = line.split('\t');
      return { id, status, title };
    });
    done(players.find((p) => p.status === 'Playing') || players.find((p) => p.status === 'Paused'));
  });
}

const mediaCommands = {
  toggle: ['play-pause'],
  back: ['position', '10-'],
  forward: ['position', '10+'],
  prev: ['previous'],
  next: ['next'],
};

app.get('/media', (req, res) => {
  getPlayer((player) => res.json(player || {}));
});

app.post('/media/:cmd', (req, res) => {
  const cmd = req.params.cmd;
  if (!Object.hasOwn(mediaCommands, cmd)) return res.sendStatus(404);
  getPlayer((player) => {
    if (!player) return res.sendStatus(404);
    execFile('playerctl', ['-p', player.id, ...mediaCommands[cmd]], (error) => {
      res.sendStatus(error ? 500 : 200);
    });
  });
});

// ---------- Windows: press-and-hold lists (needs wmctrl and xdotool) ----------
function getWindows(name, done) {
  const rule = matchers[name];
  execFile('wmctrl', ['-lx'], (error, output) => {
    if (error) return done(error);
    const list = [];
    for (const line of output.split('\n')) {
      const parts = line.match(/^(\S+)\s+-?\d+\s+(\S+)\s+\S+\s*(.*)$/);
      if (!parts) continue;
      const [, id, appName, title] = parts;
      if (rule.app.test(appName) && (!rule.title || rule.title.test(title))) list.push({ id, title });
    }
    done(null, list);
  });
}

function withWindows(req, res, done) {
  if (!Object.hasOwn(matchers, req.params.name)) return res.sendStatus(404);
  getWindows(req.params.name, (error, list) => (error ? res.sendStatus(500) : done(list)));
}

// Websites: close only the front tab (Ctrl+W). Apps: close the window.
function closeItem(name, win, done) {
  if (matchers[name].title) {
    execFile('xdotool', ['windowactivate', '--sync', win.id, 'key', '--clearmodifiers', 'ctrl+w'], done);
  } else {
    execFile('wmctrl', ['-ic', win.id], done);
  }
}

app.get('/windows/:name', (req, res) => {
  withWindows(req, res, (list) => res.json(list));
});

app.post('/windows/:name/focus/:id', (req, res) => {
  withWindows(req, res, (list) => {
    const found = list.find((w) => w.id === req.params.id);
    if (!found) return res.sendStatus(404);
    execFile('wmctrl', ['-ia', found.id], (error) => res.sendStatus(error ? 500 : 200));
  });
});

app.post('/windows/:name/close/:id', (req, res) => {
  withWindows(req, res, (list) => {
    const found = list.find((w) => w.id === req.params.id);
    if (!found) return res.sendStatus(404);
    closeItem(req.params.name, found, (error) => res.sendStatus(error ? 500 : 200));
  });
});

// "Close all" inside the popup: one at a time, so key presses don't collide
app.post('/windows/:name/close', (req, res) => {
  withWindows(req, res, (list) => {
    const next = (i) => {
      if (i >= list.length) return res.sendStatus(200);
      closeItem(req.params.name, list[i], (error) => (error ? res.sendStatus(500) : next(i + 1)));
    };
    next(0);
  });
});

// Every open app window, for the "Close All" checklist
function getAllWindows(done) {
  execFile('wmctrl', ['-lx'], (error, output) => {
    if (error) return done(error);
    const list = [];
    for (const line of output.split('\n')) {
      const parts = line.match(/^(\S+)\s+(-?\d+)\s+(\S+)\s+\S+\s*(.*)$/);
      if (!parts) continue;
      const [, id, desktop, appName, title] = parts;
      // keep terminals, dock and widgets out of the list
      if (desktop === '-1' || /kitty|terminal(?!64)|conky|plank|nemo-desktop/i.test(appName)) continue;
      list.push({ id, title });
    }
    done(null, list);
  });
}

app.get('/allwindows', (req, res) => {
  getAllWindows((error, list) => (error ? res.sendStatus(500) : res.json(list)));
});

app.post('/allwindows/close', (req, res) => {
  const ids = req.body && req.body.ids;
  if (!Array.isArray(ids)) return res.sendStatus(400);
  getAllWindows((error, list) => {
    if (error) return res.sendStatus(500);
    list.filter((w) => ids.includes(w.id)).forEach((w) => execFile('wmctrl', ['-ic', w.id], () => {}));
    res.sendStatus(200);
  });
});

// ---------- Start ----------
const port = config.port || 4000;
app.listen(port, () => {
  const lan = Object.values(os.networkInterfaces()).flat().find((i) => i.family === 'IPv4' && !i.internal);
  console.log(`Deck running on port ${port}`);
  if (lan) console.log(`Open on your tablet: http://${lan.address}:${port}`);
});
