const { Attachment } = require("../../models");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");

// ================================
// UPLOAD FILES (no issue linked)
// ================================
const uploadFiles = async (req, res) => {
  try {
    // Check if files exist
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No files uploaded",
      });
    }

    // Create upload directory if it doesn't exist
    const uploadDir = path.join("uploads", "attachments");
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    const uploadedFiles = [];

    for (const file of req.files) {
      const newPath = path.join(uploadDir, file.filename);
      fs.copyFileSync(file.path, newPath);
      fs.unlinkSync(file.path);

      const normalizedPath = newPath.replace(/\\/g, "/");

      // Build the record data
      const recordData = {
        file_name: file.filename,
        file_path: normalizedPath,
        created_at: new Date(),
      };

      // Only add uploaded_by if req.user exists
      if (req.user && req.user.user_id) {
        recordData.uploaded_by = req.user.user_id;
      }

      // Save entry in Attachment table
      const record = await Attachment.create(recordData);

      uploadedFiles.push({
        attachment_id: record.attachment_id,
        file_name: record.file_name,
        file_path: record.file_path,
      });
    }

    return res.status(201).json({
      success: true,
      message: "Files uploaded successfully",
      attachments: uploadedFiles,
    });
  } catch (error) {
    console.error("Upload error:", error);
    return res.status(500).json({
      success: false,
      message: "Error uploading files",
      error: error.message,
    });
  }
};

// ================================
// DELETE FILE BY ATTACHMENT ID
// ================================
const deleteAttachment = async (req, res) => {
  try {
    const { attachment_id } = req.params;

    const file = await Attachment.findByPk(attachment_id);
    if (!file) {
      return res.status(404).json({
        success: false,
        message: "Attachment not found",
      });
    }

    if (fs.existsSync(file.file_path)) {
      fs.unlinkSync(file.file_path);
    }

    await file.destroy();

    return res.status(200).json({
      success: true,
      message: "Attachment deleted",
      deleted_attachment: {
        attachment_id,
        file_name: file.file_name,
      },
    });
  } catch (error) {
    console.error("Delete error:", error);
    return res.status(500).json({
      success: false,
      message: "Error deleting attachment",
      error: error.message,
    });
  }
};

// ================================
// GET ATTACHMENT LIST
// ================================
const getAllAttachments = async (req, res) => {
  try {
    const attachments = await Attachment.findAll({
      order: [["created_at", "DESC"]],
      attributes: [
        "attachment_id",
        "file_name",
        "file_path",
        "uploaded_by",
        "created_at",
      ],
    });

    return res.status(200).json({
      success: true,
      count: attachments.length,
      attachments,
    });
  } catch (error) {
    console.error("Fetch error:", error);
    return res.status(500).json({
      success: false,
      message: "Error fetching attachments",
      error: error.message,
    });
  }
};

const resolveSafeAttachmentFile = (rawPath) => {
  if (!rawPath) return null;
  let cleaned = String(rawPath).replace(/\\/g, "/").trim();
  // Strip protocol/host if a full URL was passed
  cleaned = cleaned.replace(/^https?:\/\/[^/]+/i, "");
  cleaned = cleaned.replace(/^\/+/, "");
  if (!cleaned || cleaned.includes("..")) return null;

  const backendRoot = path.resolve(__dirname, "../..");
  const candidates = [];
  if (cleaned.startsWith("uploads/")) {
    candidates.push({ root: path.join(backendRoot, "uploads"), rel: cleaned.slice("uploads/".length) });
    candidates.push({ root: path.join(backendRoot, "public", "uploads"), rel: cleaned.slice("uploads/".length) });
  } else if (cleaned.startsWith("public/uploads/")) {
    candidates.push({ root: path.join(backendRoot, "public", "uploads"), rel: cleaned.slice("public/uploads/".length) });
  } else {
    candidates.push({ root: path.join(backendRoot, "uploads"), rel: cleaned });
  }

  for (const { root, rel } of candidates) {
    const resolved = path.resolve(root, rel);
    if (resolved.startsWith(root + path.sep) && fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
      return resolved;
    }
  }
  return null;
};

const OFFICE_DOCUMENT_TYPES = {
  doc: "word",
  docx: "word",
  odt: "word",
  rtf: "word",
  xls: "cell",
  xlsx: "cell",
  ods: "cell",
  ppt: "slide",
  pptx: "slide",
  odp: "slide",
};

const previewAttachment = async (req, res) => {
  try {
    const rawPath = req.query.path;
    const fullPath = resolveSafeAttachmentFile(rawPath);
    if (!fullPath) {
      return res.status(404).json({ success: false, message: "Attachment file not found." });
    }

    const ext = path.extname(fullPath).toLowerCase().replace(/^\./, "");
    const documentType = OFFICE_DOCUMENT_TYPES[ext];
    if (!documentType) {
      return res.status(200).json({ success: true, kind: "native" });
    }

    const backendRoot = path.resolve(__dirname, "../..");
    const uploadsRoot = path.join(backendRoot, "uploads");
    const publicUploadsRoot = path.join(backendRoot, "public", "uploads");
    let urlPath = "";
    if (fullPath.startsWith(uploadsRoot + path.sep)) {
      urlPath = `/uploads/${fullPath.slice(uploadsRoot.length + 1).replace(/\\/g, "/")}`;
    } else if (fullPath.startsWith(publicUploadsRoot + path.sep)) {
      urlPath = `/uploads/${fullPath.slice(publicUploadsRoot.length + 1).replace(/\\/g, "/")}`;
    } else {
      return res.status(200).json({ success: true, kind: "unsupported" });
    }

    const publicBaseUrl = (
      process.env.COLLABORATION_PUBLIC_URL ||
      `http://localhost:${process.env.PORT || 4000}`
    ).replace(/\/$/, "");
    const fileUrl = `${publicBaseUrl}${urlPath}`;
    const stat = fs.statSync(fullPath);
    const key = crypto
      .createHash("sha256")
      .update(`${urlPath}:${stat.mtimeMs}:${stat.size}`)
      .digest("hex")
      .slice(0, 32);

    const config = {
      width: "100%",
      height: "100%",
      type: "desktop",
      document: {
        fileType: ext,
        key,
        title: path.basename(fullPath),
        url: fileUrl,
        permissions: {
          edit: false,
          download: true,
          print: true,
          review: false,
          comment: false,
          copy: true,
        },
      },
      documentType,
      editorConfig: {
        mode: "view",
        user: {
          id: String(req.user?.user_id || "viewer"),
          name: req.user?.full_name || req.user?.email || "Viewer",
        },
        customization: {
          compactHeader: true,
          toolbarNoTabs: true,
          hideRightMenu: true,
        },
      },
    };

    const secret =
      process.env.ONLYOFFICE_JWT_ENABLED === "true"
        ? process.env.ONLYOFFICE_JWT_SECRET
        : null;
    if (secret) {
      config.token = jwt.sign(config, secret);
    }

    return res.status(200).json({
      success: true,
      kind: "onlyoffice",
      documentServerUrl: process.env.ONLYOFFICE_URL || "/onlyoffice",
      config,
    });
  } catch (error) {
    console.error("Preview error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to generate attachment preview",
      error: error.message,
    });
  }
};

module.exports = {
  uploadFiles,
  deleteAttachment,
  getAllAttachments,
  previewAttachment,
};
