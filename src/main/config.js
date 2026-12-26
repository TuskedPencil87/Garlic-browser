'use strict';

const CLOVES = [
  {
    id: 'social',
    name: 'Social',
    order: 1,
    policy: { blockLevel: 'strict', peelOnLoad: 0, notifications: false }
  },
  {
    id: 'lectura',
    name: 'Lectura',
    order: 2,
    policy: { blockLevel: 'moderate', peelOnLoad: 3, notifications: false }
  },
  {
    id: 'trabajo',
    name: 'Trabajo',
    order: 3,
    policy: { blockLevel: 'minimal', peelOnLoad: 0, notifications: true }
  },
  {
    id: 'sin-clasificar',
    name: 'Sin clasificar',
    order: 4,
    policy: { blockLevel: 'moderate', peelOnLoad: 0, notifications: false }
  }
];

const DEFAULT_RULES = [
  { domain: 'instagram.com', clove: 'social' },
  { domain: 'facebook.com', clove: 'social' },
  { domain: 'twitter.com', clove: 'social' },
  { domain: 'x.com', clove: 'social' },
  { domain: 'tiktok.com', clove: 'social' },
  { domain: 'reddit.com', clove: 'social' },
  { domain: 'linkedin.com', clove: 'social' },
  { domain: 'youtube.com', clove: 'social' },

  { domain: 'wikipedia.org', clove: 'lectura' },
  { domain: 'medium.com', clove: 'lectura' },
  { domain: 'substack.com', clove: 'lectura' },
  { domain: 'elpais.com', clove: 'lectura' },
  { domain: 'nytimes.com', clove: 'lectura' },

  { domain: 'github.com', clove: 'trabajo' },
  { domain: 'gitlab.com', clove: 'trabajo' },
  { domain: 'notion.so', clove: 'trabajo' },
  { domain: 'trello.com', clove: 'trabajo' },
  { domain: 'linear.app', clove: 'trabajo' },
  { domain: 'docs.google.com', clove: 'trabajo' }
];

const BLOCK_LISTS = {
  strict: [
    'doubleclick.net',
    'googlesyndication.com',
    'google-analytics.com',
    'googletagmanager.com',
    'connect.facebook.net',
    'scorecardresearch.com',
    'quantserve.com',
    'amazon-adsystem.com',
    'taboola.com',
    'outbrain.com'
  ],
  moderate: [
    'doubleclick.net',
    'googlesyndication.com',
    'google-analytics.com',
    'googletagmanager.com',
    'scorecardresearch.com'
  ],
  minimal: [
    'doubleclick.net',
    'googlesyndication.com'
  ]
};

const SEARCH_BASE = 'https://duckduckgo.com/?q=';
const DOOM_URL = 'clove://doom/doom.html';

function searchUrl(query) {
  return `${SEARCH_BASE}${encodeURIComponent(String(query || '').trim())}`;
}

function isDoomQuery(query) {
  return String(query || '').trim().replace(/\s+/g, ' ').toLowerCase() === 'doom day';
}

function doomLanguageUrl(language) {
  return `${DOOM_URL}?lang=${language === 'es' ? 'es' : 'en'}`;
}

function localizeDoomUrl(url, language) {
  const value = String(url || '');
  return value === DOOM_URL || value.startsWith(`${DOOM_URL}?`)
    ? doomLanguageUrl(language)
    : value;
}

function doomUrlFromSearchUrl(url, language) {
  try {
    const parsed = new URL(String(url || ''));
    if (!/^https?:$/.test(parsed.protocol)) return null;
    if (parsed.hostname.toLowerCase().replace(/^www\./, '') !== 'duckduckgo.com') return null;
    return isDoomQuery(parsed.searchParams.get('q')) ? doomLanguageUrl(language) : null;
  } catch {
    return null;
  }
}

function normalizeUrl(input) {
  const value = String(input || '').trim();
  if (!value) return 'about:blank';
  if (/^(about:|data:)/i.test(value)) return value;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) return value;
  if (/^localhost(:\d+)?(\/|$)/i.test(value)) return `http://${value}`;
  if (/^\[?\d+\.\d+\.\d+\.\d+\]?(:\d+)?(\/|$)/.test(value)) return `https://${value}`;
  if (/^[\w-]+(\.[\w-]+)+(:\d+)?(\/|$|\?)/.test(value) && !/\s/.test(value)) return `https://${value}`;
  if (isDoomQuery(value)) return DOOM_URL;
  return searchUrl(value);
}

module.exports = {
  CLOVES, DEFAULT_RULES, BLOCK_LISTS, SEARCH_BASE, DOOM_URL,
  searchUrl, normalizeUrl, isDoomQuery, doomLanguageUrl, localizeDoomUrl, doomUrlFromSearchUrl
};
