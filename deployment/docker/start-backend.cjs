const path = require('node:path');
// First-run token generation and logging live in the shared backend bootstrap.
require(path.resolve(__dirname, '../../apps/backend/dist/src/main.js'));
