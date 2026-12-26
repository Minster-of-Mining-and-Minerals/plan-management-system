const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
const http = require("http");
const jwt = require("jsonwebtoken");
const { Server } = require("socket.io");
const path = require("path");
const bodyParser = require("body-parser");

dotenv.config();

const { swaggerUi, swaggerSpec } = require("./swagger");

// ================== Here Import Routes=================

// User Management Routes
const userRoute = require("./routers/user/userRoutes");
const roleRoute = require("./routers/user/roleRoutes");
const userRoleRoute = require("./routers/user/userRoleRoutes");
const authRoute = require("./routers/user/authRoutes");
const permissionRoute = require("./routers/user/permissionRoutes");
const permissionGroupRoute = require("./routers/user/permissionGroupRoutes");
const changePasswordRoutes = require("./routers/user/passwordChangeRoutes");
const forgotPasswordRoutes = require("./routers/user/forgotPasswordRoutes");
const userSessionRoutes = require("./routers/user/userSessionRoutes");
const sessionAdminRoutes = require("./routers/admin/sessionAdminRoutes");

// Structure Routes
const governmentStructureRoutes = require("./routers/structure/governmentStructureRoutes");
const internalStructureRoutes = require("./routers/structure/internalStructureRoutes");
const regionRoutes = require("./routers/structure/regionRoutes");
const regionalStructureRoutes = require("./routers/structure/regionalStructureRoutes");
const regionalBrandingRoutes = require("./routers/config/regionalBrandingRoutes");
const regionalOperationalRoutes = require("./routers/structure/regionalOperationalRoutes");
const regionalPlanRoutes = require("./routers/plan/regionalPlanRoutes");
const companyRoutes = require("./routers/structure/companyRoutes");
const companyLicenseRoutes = require("./routers/structure/companyLicenseRoutes");
const licenseTypeRoutes = require("./routers/structure/licenseTypeRoutes");
const companyStructureRoutes = require("./routers/structure/companyStructureRoutes");
const companyBrandingRoutes = require("./routers/config/companyBrandingRoutes");
const companyOperationalRoutes = require("./routers/structure/companyOperationalRoutes");
const companyPlanRoutes = require("./routers/plan/companyPlanRoutes");
const purchasingCenterRoutes = require("./routers/structure/purchasingCenterRoutes");
const purchasingCenterBrandingRoutes = require("./routers/config/purchasingCenterBrandingRoutes");
const purchasingCenterOperationalRoutes = require("./routers/structure/purchasingCenterOperationalRoutes");
const gclRoutes = require("./routers/gcl/gclRoutes");

// Gold Purchasing & Operations Routes
const goldMeasurementUnitRoutes = require("./routers/gold/goldMeasurementUnitRoutes");
const asmMinerRoutes = require("./routers/gold/asmMinerRoutes");
const goldPurchaseRoutes = require("./routers/gold/goldPurchaseRoutes");
const goldDailyReportRoutes = require("./routers/gold/goldDailyReportRoutes");
const goldOversightRoutes = require("./routers/gold/goldOversightRoutes");
const goldPriceConfigurationRoutes = require("./routers/gold/goldPriceConfigurationRoutes");
const goldParametersRoutes = require("./routers/gold/goldParametersRoutes");

// Production Configuration & Company Production Routes
const productionConfigRoutes = require("./routers/production/productionConfigRoutes");
const companyProductionRoutes = require("./routers/production/companyProductionRoutes");

// National Reporting Framework Routes
const nationalReportingRoutes = require("./routers/nationalReporting/nationalReportingRoutes");
const regionalNationalReportingRoutes = require("./routers/nationalReporting/regionalNationalReportingRoutes");

// Plan Management Routes
const planRoutes = require("./routers/plan/planRoutes");
const planAssignmentRoutes = require("./routers/plan/planAssignmentRoutes");
const performanceColorThresholdRoutes = require("./routers/config/performanceColorThresholdRoutes");
const brandingRoutes = require("./routers/config/brandingRoutes");
const systemSettingsRoutes = require("./routers/config/systemSettingsRoutes");
const systemAuditLogRoutes = require("./routers/config/systemAuditLogRoutes");
const noteRoutes = require("./routers/config/noteRoutes");
const notificationRoutes = require("./routers/notification/notificationRoutes");
const issueRoutes = require("./routers/issue/issueRoutes");
const issueCategoryRoutes = require("./routers/issue/issueCategoryRoutes");
const formConfigContainerRoutes = require("./routers/issue/formConfigContainerRoutes");
const regionalIssueRoutes = require("./routers/issue/regionalIssueRoutes");
const federalRegionalEscalationRoutes = require("./routers/issue/federalRegionalEscalationRoutes");
const inspectionAnalyticsRoutes = require("./routers/inspection/inspectionAnalyticsRoutes");
const shortTermPlanRoutes = require("./routers/shortTermPlan/shortTermPlanRoutes");

// ================== Attachment Routes ==========================
const attachmentRoute = require("./routers/attachment-routes/attachmentRoute");
const { mountCollaboration } = require("./collaborationIntegration");

const app = express();
const appServer = http.createServer(app);

app.use(
  express.json({
    verify: (req, res, buf) => {
      if (!buf.length) return; // allow empty body
      try {
        JSON.parse(buf);
      } catch (e) {
        // Don't throw the error after sending response
        const error = new Error("Invalid JSON payload");
        error.status = 400;
        error.expose = true;
        throw error;
      }
    },
  })
);

app.use(bodyParser.json({ limit: "10mb" }));
app.use(bodyParser.urlencoded({ extended: true, limit: "10mb" }));

// ===========Serve static files (PDFs, uploads)=====================
app.use(
  express.static(path.join(__dirname, "public"), {
    setHeaders: (res, filePath) => {
      res.set("Access-Control-Allow-Origin", "*");
      res.set("Access-Control-Allow-Methods", "GET,HEAD,OPTIONS");
      res.set("Access-Control-Allow-Headers", "Content-Type");
      if (filePath.endsWith(".pdf")) {
        res.set("Content-Disposition", "inline");
      }
    },
  })
);

app.use(
  "/uploads",
  express.static(path.join(__dirname, "uploads"), {
    setHeaders: (res, filePath) => {
      res.set("Access-Control-Allow-Origin", "*");
      res.set("Access-Control-Allow-Methods", "GET,HEAD,OPTIONS");
      res.set("Access-Control-Allow-Headers", "Content-Type");
      if (/\.(pdf|txt|csv|md|json|xml|log|png|jpe?g|gif|webp|svg)$/i.test(filePath)) {
        res.set("Content-Disposition", "inline");
      }
    },
  })
);

// ================== CORS Configuration ==================
const allowedOrigins = [
  "http://localhost:3000",
  "http://localhost:3001",
  "http://localhost:4000",
  "http://10.0.71.213:3000",
  "http://10.0.71.213:4000",
  process.env.FRONTEND_URL,
  process.env.APP_URL,
].filter(Boolean);
const corsOptions = {
  origin: (origin, callback) => {
    // Allow non-browser / same-origin requests (no Origin header)
    if (!origin || allowedOrigins.includes(origin) || process.env.NODE_ENV !== "production") {
      callback(null, true);
      return;
    }
    callback(null, allowedOrigins.includes(origin));
  },
  methods: "GET,HEAD,PUT,PATCH,POST,DELETE",
  credentials: true,
  optionsSuccessStatus: 204,
};
app.use(cors(corsOptions));

// ================== Database Connection ==================
const { sequelize } = require("./models");

sequelize
  .authenticate()
  .then(() => console.log(" Database connected successfully"))
  .catch((err) => console.error(" Database connection error:", err));

// ================== Swagger Setup ==================
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));

// ================== API Routes go here ==================


// Company support activity log: records changes federal staff make to companies.
const companySupportAudit = require("./middlewares/companySupportAudit");
app.use(
  [
    "/api/users",
    "/api/roles",
    "/api/company/roles",
    "/api/permission-groups",
    "/api/admin/sessions",
    "/api/companies",
    "/api/licenses",
    "/api/company-structures",
    "/api/company-branding",
    "/api/companybranding",
    "/api/company/plans",
    "/api/company",
    "/api/production/company",
  ],
  companySupportAudit
);

// User Management Routes
app.use("/api/company-managers", require("./routers/user/companyManagerRoutes"));
app.use("/api/users", userRoute);
app.use("/api/roles", roleRoute);
app.use("/api/company/roles", roleRoute);
app.use("/api/user-roles", userRoleRoute);
app.use("/api/auth", authRoute);
app.use("/api/auth/forgot-password", forgotPasswordRoutes);
app.use("/api/change-password", changePasswordRoutes);
app.use("/api/permissions", permissionRoute);
app.use("/api/permission-groups", permissionGroupRoute);
app.use("/api/user/sessions", userSessionRoutes);
app.use("/api/admin/sessions", sessionAdminRoutes);


// Structure Routes
app.use("/api/government-structures", governmentStructureRoutes);
app.use("/api/internal-structures", internalStructureRoutes);
app.use("/api/regions", regionRoutes);
app.use("/api/regional-structures", regionalStructureRoutes);
app.use("/api/regional-branding", regionalBrandingRoutes);
app.use("/api/regional/plans", regionalPlanRoutes);
app.use("/api/regional/issues", regionalIssueRoutes);
app.use("/api/regional", regionalOperationalRoutes);
app.use("/api/companies", companyRoutes);
app.use("/api/licenses", companyLicenseRoutes);
app.use("/api/license-types", licenseTypeRoutes);
app.use("/api/company-structures", companyStructureRoutes);
app.use("/api/company-branding", companyBrandingRoutes);
app.use("/api/companybranding", companyBrandingRoutes);
app.use("/api/company/plans", companyPlanRoutes);
app.use("/api/company", companyOperationalRoutes);

// Production Configuration & Company Production Routes
app.use("/api/production/config", productionConfigRoutes);
app.use("/api/minerals", require("./routers/production/mineralRoutes"));
app.use("/api/mineral-categories", require("./routers/production/mineralCategoryRoutes"));
app.use("/api/production/company", companyProductionRoutes);

app.use("/api/purchasing-centers", purchasingCenterRoutes);
app.use("/api/purchasing-center-branding", purchasingCenterBrandingRoutes);
app.use("/api/purchasing-center", purchasingCenterOperationalRoutes);
app.use("/api/gcl", gclRoutes);

// Gold Purchasing Operations & Oversight Routes
app.use("/api/gold/units", goldMeasurementUnitRoutes);
app.use("/api/gold/asm", asmMinerRoutes);
app.use("/api/gold/purchases", goldPurchaseRoutes);
app.use("/api/gold/reports", goldDailyReportRoutes);
app.use("/api/gold/prices", goldPriceConfigurationRoutes);
app.use("/api/gold/parameters", goldParametersRoutes);
app.use("/api/v1/gold/parameters", goldParametersRoutes);
app.use("/api/gold", goldOversightRoutes);
app.use("/api/v1/gold", goldOversightRoutes);

// Plan Management Routes
app.use("/api/plan", planRoutes);
app.use("/api/plan-assignments", planAssignmentRoutes);

// National Reporting Framework Routes
app.use("/api/national-reporting", nationalReportingRoutes);
app.use("/api/regional/national-reporting", regionalNationalReportingRoutes);
// Cascaded reporting: a region / zone runs its own reporting for the units below it
app.use("/api/regional/sub-reporting/:ownerRegionId", require("./routers/nationalReporting/regionalSubReportingRoutes"));
app.use("/api/short-term-plans", shortTermPlanRoutes);
app.use("/api/performance-color-thresholds", performanceColorThresholdRoutes);
app.use("/api/branding", brandingRoutes);
app.use("/api/system-settings", systemSettingsRoutes);
app.use("/api/system-audit-logs", systemAuditLogRoutes);
app.use("/api/notes", noteRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/issues", issueRoutes);
app.use("/api/issue-categories", issueCategoryRoutes);
app.use("/api/form-config-containers", formConfigContainerRoutes);
app.use("/api/federal-regional-escalations", federalRegionalEscalationRoutes);

// Inspection Analytics Integration Routes
app.use("/api/inspection-analytics", inspectionAnalyticsRoutes);
app.use("/api/v1/inspection-analytics", inspectionAnalyticsRoutes);

// ================== Api Attachment Routes =====================
app.use("/api/attachments", attachmentRoute);

// ================== Root Endpoint ==================
app.get("/", (req, res) => {
  res.json({ message: "Welcome to Issue Tracking System API 🚀" });
});

// ================== Error Handler ==================
app.use((err, req, res, next) => {
  console.error("Error:", err.message);

  if (err?.name === "SequelizeUniqueConstraintError") {
    const fieldMsgs = Array.isArray(err.errors)
      ? err.errors.map((e) => e.message || `${e.path} must be unique`).filter(Boolean)
      : [];
    const constraint = err.parent?.constraint ? ` (${err.parent.constraint})` : "";
    const detail = err.parent?.detail || fieldMsgs.join("; ");
    return res.status(409).json({
      success: false,
      message: detail
        ? `Duplicate record conflict${constraint}: ${detail}`
        : `Duplicate record conflict${constraint}.`,
      errors: fieldMsgs,
    });
  }

  if (err?.name === "SequelizeValidationError") {
    const fieldMsgs = Array.isArray(err.errors)
      ? err.errors.map((e) => (e.path ? `${e.path}: ${e.message}` : e.message)).filter(Boolean)
      : [];
    return res.status(400).json({
      success: false,
      message: fieldMsgs.length > 0 ? fieldMsgs.join("; ") : err.message || "Validation failed.",
      errors: fieldMsgs,
    });
  }

  if (err?.name === "SequelizeForeignKeyConstraintError") {
    return res.status(400).json({
      success: false,
      message: err.parent?.detail || "Invalid reference: related record not found or in use.",
    });
  }

  res.status(err.status || 500).json({
    success: false,
    message: err.message || "Internal Server Error",
  });
});

// ================== Socket.IO Setup ==================
const socketServer = http.createServer();
const io = new Server(socketServer, {
  cors: corsOptions,
});

const onlineUsers = new Map();

io.use((socket, next) => {
  const token = socket.handshake.auth?.token || socket.handshake.query?.token;
  if (!token) {
    return next(new Error("Socket authentication required"));
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    socket.userId = decoded.user_id;
    return next();
  } catch {
    return next(new Error("Invalid socket token"));
  }
});

io.on("connection", (socket) => {
  const userId = socket.userId;

  if (userId) {
    onlineUsers.set(userId, socket.id);
    console.log(` User ${userId} connected: ${socket.id}`);
  }

  socket.on("disconnect", () => {
    if (userId) {
      onlineUsers.delete(userId);
    }
    console.log(`User ${userId} disconnected`);
  });
});

// ================== Start App Server ==================
const { warmSystemSettingsCache } = require("./services/systemSettingsService");

const appPort = process.env.PORT || 4000;
const appHost = process.env.HOST || "0.0.0.0";
const socketPort = process.env.SOCKET_PORT || 5000;
const socketHost = process.env.SOCKET_HOST || "0.0.0.0";

if (require.main === module) {
  warmSystemSettingsCache()
    .catch((error) => {
      console.error("Failed to warm system settings cache:", error.message);
    })
    .finally(async () => {
      try {
        await mountCollaboration(app);
      } catch (error) {
        console.error("Failed to mount collaboration routes:", error.message);
        if (process.env.NODE_ENV === "production") {
          process.exit(1);
        }
      }

      appServer.listen(appPort, appHost, () => {
        console.log(` App server running at http://${appHost}:${appPort}`);
        try {
          const {
            startExecutionWindowOverrideExpiryJob,
          } = require("./jobs/executionWindowOverrideExpiryJob");
          startExecutionWindowOverrideExpiryJob();
        } catch (error) {
          console.error("Failed to start execution window override expiry job:", error.message);
        }
      });
    });

  socketServer.listen(socketPort, socketHost, () => {
    console.log(`Socket.IO server running at http://${socketHost}:${socketPort}`);
  });
}

// Make Socket.IO accessible globally
app.set("socketio", io);
app.set("io", io);

module.exports = { appServer, io, onlineUsers };

// Expose the server using
// cloudflared tunnel --url http://localhost:4000
