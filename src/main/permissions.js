'use strict';

const KNOWN_PERMISSIONS = new Set(['network', 'peel:structure', 'read:dom', 'classify']);

function unknownPermissions(manifest) {
  return (Array.isArray(manifest.permissions) ? manifest.permissions : [])
    .filter((permission) => !KNOWN_PERMISSIONS.has(permission));
}

// Un permiso solo vale en los dientes declarados por el paquete.
function allows(pkg, permission, cloveId) {
  if (!pkg || !cloveId) return false;
  const permissions = Array.isArray(pkg.permissions) ? pkg.permissions : [];
  const cloves = Array.isArray(pkg.cloves) ? pkg.cloves : [];
  return permissions.includes(permission) && cloves.includes(cloveId);
}

module.exports = { KNOWN_PERMISSIONS, unknownPermissions, allows };
