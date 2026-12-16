"use strict";

/**
 * Reporting owner scope (cascaded national reporting).
 *
 * Federal owns the national reporting framework (owner_region_id = NULL).
 * A region / zone can run its own reporting framework for the units directly
 * below it (owner_region_id = that unit). The federal routes and the
 * "sub-reporting" routes run each request inside a scope, and model hooks
 * (models/hooks/reportingOwnerScope.js) filter plans, KPIs, categories,
 * assignments and published records to that owner.
 *
 * Requests that are NOT scoped (e.g. a unit reading the KPIs assigned to it)
 * are not filtered.
 */

const { AsyncLocalStorage } = require("async_hooks");

const storage = new AsyncLocalStorage();

/**
 * @param {{ ownerId: string|null, categoryOwnerIds?: (string|null)[] }} scope
 *   ownerId: null = federal; otherwise the issuing unit (region / zone)
 *   categoryOwnerIds: owners whose categories are visible (own + units above + federal)
 */
function runInReportingScope(scope, fn) {
  return storage.run({ ...scope }, fn);
}

function getReportingScope() {
  return storage.getStore() || null;
}

/** Express middleware factory. resolve(req) -> scope object (or throws). */
function reportingScopeMiddleware(resolve) {
  return async (req, res, next) => {
    try {
      const scope = await resolve(req);
      req.reportingScope = scope;
      storage.run({ ...scope }, () => next());
    } catch (err) {
      return res.status(err.status || 500).json({ success: false, message: err.message });
    }
  };
}

module.exports = {
  runInReportingScope,
  getReportingScope,
  reportingScopeMiddleware,
};
