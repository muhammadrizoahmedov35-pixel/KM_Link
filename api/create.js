'use strict';
const { getDb } = require('../lib/db');
const { createHandler } = require('../lib/handlers');
module.exports = createHandler(getDb);
