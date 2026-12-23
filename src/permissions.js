'use strict';

// Per-site decisions for camera, microphone, location and notifications.
// Stored as { "https://meet.google.com": { camera: "allow", ... } }.

const KINDS = ['camera', 'microphone', 'location', 'notifications', 'clipboard', 'popups'];

const LABELS = {
  camera: 'camera',
  microphone: 'microphone',
  location: 'location',
  notifications: 'notifications',
  clipboard: 'copied text and pictures',
  popups: 'pop-ups',
};

// Which kinds a Chromium permission request is about; null = not one we prompt for.
function kindsFor(permission, details = {}) {
  if (permission === 'media') {
    const types = Array.isArray(details.mediaTypes) ? details.mediaTypes : [];
    const kinds = [];
    if (types.includes('video')) kinds.push('camera');
    if (types.includes('audio')) kinds.push('microphone');
    return kinds.length ? kinds : null;
  }
  if (permission === 'geolocation') return ['location'];
  if (permission === 'notifications') return ['notifications'];
  if (permission === 'clipboard-read') return ['clipboard'];
  return null;
}

// Same, for permission checks (navigator.permissions, Notification.permission).
function kindForCheck(permission, details = {}) {
  if (permission === 'media') {
    if (details.mediaType === 'video') return 'camera';
    if (details.mediaType === 'audio') return 'microphone';
    return null;
  }
  if (permission === 'geolocation') return 'location';
  if (permission === 'notifications') return 'notifications';
  if (permission === 'clipboard-read') return 'clipboard';
  return null;
}

// "camera and microphone", "location" ...
function describe(kinds) {
  const words = kinds.map((k) => LABELS[k] || k);
  if (words.length <= 1) return words.join('');
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

class SitePermissions {
  constructor(store) {
    this.store = store; // Store with object data
  }

  get(origin, kind) {
    const site = this.store.data[origin];
    const v = site && site[kind];
    return v === 'allow' || v === 'block' ? v : null;
  }

  // 'allow' only if every kind is allowed, 'block' if any is blocked, else 'ask'.
  decide(origin, kinds) {
    const values = kinds.map((k) => this.get(origin, k));
    if (values.includes('block')) return 'block';
    if (values.every((v) => v === 'allow')) return 'allow';
    return 'ask';
  }

  set(origin, kinds, value) {
    if (!origin || !['allow', 'block'].includes(value)) return;
    const site = { ...(this.store.data[origin] || {}) };
    for (const k of kinds) if (KINDS.includes(k)) site[k] = value;
    this.store.data[origin] = site;
    this.store.save();
  }

  reset(origin) {
    if (Object.prototype.hasOwnProperty.call(this.store.data, origin)) {
      delete this.store.data[origin];
      this.store.save();
    }
  }

  list() {
    return Object.entries(this.store.data)
      .filter(([, site]) => site && typeof site === 'object')
      .map(([origin, site]) => ({
        origin,
        perms: KINDS.filter((k) => site[k] === 'allow' || site[k] === 'block').map((k) => ({ kind: k, value: site[k] })),
      }))
      .filter((s) => s.perms.length)
      .sort((a, b) => a.origin.localeCompare(b.origin));
  }
}

module.exports = { SitePermissions, kindsFor, kindForCheck, describe, KINDS };
