const { Attachment } = require("../../models");
const path = require("path");
const fs = require("fs");
const mammoth = require("mammoth");
const WordExtractor = require("word-extractor");
const XLSX = require("xlsx");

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

const previewAttachment = async (req, res) => {
  try {
    const rawPath = req.query.path;
    const fullPath = resolveSafeAttachmentFile(rawPath);
    if (!fullPath) {
      return res.status(404).json({ success: false, message: "Attachment file not found." });
    }

    const ext = path.extname(fullPath).toLowerCase();

    if (ext === ".docx") {
      const result = await mammoth.convertToHtml({ path: fullPath });
      return res.status(200).json({ success: true, kind: "html", html: result.value || "" });
    }

    if (ext === ".doc") {
      const extractor = new WordExtractor();
      const extracted = await extractor.extract(fullPath);
      return res.status(200).json({ success: true, kind: "text", text: extracted.getBody() || "" });
    }

    if ([".xlsx", ".xls", ".ods", ".csv"].includes(ext)) {
      const workbook = XLSX.readFile(fullPath);
      const sheets = workbook.SheetNames.slice(0, 10).map((name) => {
        const ws = workbook.Sheets[name];
        const rawRows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
        const rows = rawRows.slice(0, 500).map((row) =>
          (Array.isArray(row) ? row.slice(0, 50) : []).map((cell) =>
            cell === null || cell === undefined ? "" : String(cell)
          )
        );
        return { name, rows, truncated: rawRows.length > 500 };
      });
      return res.status(200).json({ success: true, kind: "spreadsheet", sheets });
    }

    if ([".txt", ".log", ".md", ".json", ".xml", ".tsv"].includes(ext)) {
      const stat = fs.statSync(fullPath);
      const maxBytes = 512 * 1024;
      const fd = fs.openSync(fullPath, "r");
      const len = Math.min(stat.size, maxBytes);
      const buf = Buffer.alloc(len);
      fs.readSync(fd, buf, 0, len, 0);
      fs.closeSync(fd);
      return res.status(200).json({
        success: true,
        kind: "text",
        text: buf.toString("utf8"),
        truncated: stat.size > maxBytes,
      });
    }

    return res.status(200).json({ success: true, kind: "unsupported" });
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
