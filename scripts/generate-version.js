// Genera public/manage/version.json (nombre, versión de package.json y fecha del build),
// igual que 10490_LATAM_ui-interconnect-frontend_IIT. Corre en `npm install` (postinstall),
// así que en Jenkins queda generado antes de `npm run build`. La app lo publica en /manage/version.json.
const { mkdirSync, writeFileSync } = require('fs');
const { dirname } = require('path');
const { name, version } = require('../package.json');

const filePath = './public/manage/version.json';

const versionInfo = {
  name: name,
  version: version,
  buildDate: new Date().toISOString(),
};

mkdirSync(dirname(filePath), { recursive: true });
writeFileSync(filePath, JSON.stringify(versionInfo, null, 2), { encoding: 'utf8' });
