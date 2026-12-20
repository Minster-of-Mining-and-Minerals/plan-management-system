"use strict";

const goldPurchaseService = require("../../services/goldPurchaseService");
const { AUDIT_MODULES, safeRecordAudit } = require("../../services/auditLogService");

async function recordPurchase(req, res) {
  try {
    const purchase = await goldPurchaseService.recordPurchase(req.body, req.user);
    await safeRecordAudit(req, {
      module: AUDIT_MODULES.GOLD_PURCHASES,
      action: "create",
      entityId: purchase?.gold_purchase_id || purchase?.id || null,
      entityLabel: purchase?.receipt_number || purchase?.seller_name || "Gold Purchase",
      summary: `Recorded gold purchase (${purchase?.weight_grams ?? req.body?.weight_grams ?? ""} g)`,
      newValues: { receipt_number: purchase?.receipt_number, weight_grams: purchase?.weight_grams },
    });
    return res.status(201).json({
      success: true,
      message: "Gold purchase recorded successfully.",
      data: purchase,
    });
  } catch (error) {
    console.error("Error recording gold purchase:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to record gold purchase.",
    });
  }
}

async function listPurchases(req, res) {
  try {
    const results = await goldPurchaseService.listPurchases(req.query, req.user);
    return res.status(200).json({
      success: true,
      data: results.items,
      pagination: {
        total: results.total,
        page: results.page,
        limit: results.limit,
        total_pages: results.total_pages,
      },
    });
  } catch (error) {
    console.error("Error listing gold purchases:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to list gold purchases.",
    });
  }
}

async function getPurchaseById(req, res) {
  try {
    const { id } = req.params;
    const purchase = await goldPurchaseService.getPurchaseById(id, req.user);
    return res.status(200).json({
      success: true,
      data: purchase,
    });
  } catch (error) {
    console.error("Error fetching gold purchase details:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to fetch gold purchase details.",
    });
  }
}

async function cancelPurchase(req, res) {
  try {
    const { id } = req.params;
    const { reason } = req.body;
    const purchase = await goldPurchaseService.cancelPurchase(id, reason, req.user);
    await safeRecordAudit(req, {
      module: AUDIT_MODULES.GOLD_PURCHASES,
      action: "update",
      entityId: id,
      entityLabel: purchase?.receipt_number || id,
      summary: `Cancelled gold purchase (${reason || "no reason"})`,
      newValues: { status: "cancelled", reason },
    });
    return res.status(200).json({
      success: true,
      message: "Gold purchase cancelled successfully.",
      data: purchase,
    });
  } catch (error) {
    console.error("Error cancelling gold purchase:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to cancel gold purchase.",
    });
  }
}

async function deletePurchase(req, res) {
  try {
    const { id } = req.params;
    const deleted = await goldPurchaseService.deletePurchase(id, req.user);
    await safeRecordAudit(req, {
      module: AUDIT_MODULES.GOLD_PURCHASES,
      action: "delete",
      entityId: id,
      entityLabel: deleted?.receipt_number || id,
      summary: `Deleted gold purchase ${deleted?.receipt_number || id}`,
    });
    return res.status(200).json({
      success: true,
      message: "Gold purchase deleted permanently.",
      data: deleted,
    });
  } catch (error) {
    console.error("Error deleting gold purchase:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.message || "Failed to delete gold purchase.",
    });
  }
}

module.exports = {
  recordPurchase,
  listPurchases,
  getPurchaseById,
  cancelPurchase,
  deletePurchase,
};
