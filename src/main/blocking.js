'use strict';

const { BLOCK_LISTS } = require('./config');

function setupBlocking(session, blockLevel, onBlocked) {
  const blockedHosts = BLOCK_LISTS[blockLevel] || BLOCK_LISTS.moderate;

  session.webRequest.onBeforeRequest({ urls: ['*://*/*'] }, (details, callback) => {
    let host = '';
    try {
      host = new URL(details.url).hostname.toLowerCase();
    } catch {
      return callback({});
    }

    const blocked = blockedHosts.some((entry) => host === entry || host.endsWith(`.${entry}`));
    if (blocked) {
      onBlocked(details.url, host);
      return callback({ cancel: true });
    }

    callback({});
  });
}

module.exports = { setupBlocking };
