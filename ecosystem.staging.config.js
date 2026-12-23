// eslint-disable-next-line @typescript-eslint/no-require-imports
const ecosystem = require('./scripts/deploy/ecosystem.cjs');
module.exports = ecosystem('orggrid-staging', 3021);
