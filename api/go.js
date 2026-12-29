'use strict';
const { getDb } = require('../lib/db');
const { goHandler } = require('../lib/handlers');
module.exports = goHandler(getDb);
