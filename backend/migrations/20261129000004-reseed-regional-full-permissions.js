"use strict";

const { reseedRegionalPermissionsAndUsers } = require("../scripts/reseed-regional-full-permissions");

module.exports = {
  up: async (queryInterface, Sequelize) => {
    console.log("[MIGRATION] Running reseed-regional-full-permissions migration...");
    await reseedRegionalPermissionsAndUsers();
  },

  down: async (queryInterface, Sequelize) => {
    console.log("[MIGRATION] reseed-regional-full-permissions down migration (noop)");
  },
};
