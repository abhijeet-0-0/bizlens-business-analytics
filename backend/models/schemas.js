import { mongoose } from "../config/db.js";

const toJSON = {
  virtuals: true,
  versionKey: false,
  transform: (_, ret) => {
    ret.id = String(ret._id);
    delete ret._id;
    return ret;
  },
};

const userSchema = new mongoose.Schema(
  {
    full_name: { type: String, required: true, trim: true, maxlength: 120 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    password_hash: { type: String, required: true },
    business_name: { type: String, required: true, trim: true, maxlength: 160 },
    business_category: { type: String, default: "", trim: true, maxlength: 100 },
    currency: {
      type: String,
      enum: ["INR", "USD", "EUR", "GBP", "AED"],
      default: "INR",
    },
    is_demo: { type: Boolean, default: false },
    token_version: { type: Number, default: 0 },
    theme: { type: String, enum: ["light", "dark"], default: "light" },
    notifications: {
      insights: { type: Boolean, default: true },
    },
    thresholds: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({}),
    },
  },
  { timestamps: { createdAt: "created_at", updatedAt: "updated_at" }, toJSON },
);

const sessionSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    expires_at: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  },
  { versionKey: false },
);

const categorySchema = new mongoose.Schema(
  {
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    category_name: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, default: "", maxlength: 255 },
  },
  { toJSON },
);
categorySchema.index({ user_id: 1, category_name: 1 }, { unique: true });

const productSchema = new mongoose.Schema(
  {
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    category_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      required: true,
    },
    category_name: { type: String, required: true, trim: true, maxlength: 100 },
    product_name: { type: String, required: true, trim: true, maxlength: 150 },
    sku: { type: String, required: true, trim: true, maxlength: 70 },
    cost_price: { type: Number, required: true, min: 0 },
    selling_price: { type: Number, required: true, min: 0 },
    archived: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: "created_at", updatedAt: "updated_at" }, toJSON },
);
productSchema.index({ user_id: 1, sku: 1 }, { unique: true });
productSchema.index({ user_id: 1, archived: 1, category_name: 1 });

const orderItemSchema = new mongoose.Schema(
  {
    product_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    product_name: { type: String, required: true },
    sku: { type: String, required: true },
    category_name: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    unit_selling_price: { type: Number, required: true, min: 0 },
    unit_cost_price: { type: Number, required: true, min: 0 },
    discount_percentage: { type: Number, default: 0, min: 0, max: 100 },
  },
  { _id: false },
);

const orderSchema = new mongoose.Schema(
  {
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    order_ref: { type: String, required: true, trim: true, maxlength: 80 },
    order_date: { type: String, required: true },
    customer_name: { type: String, required: true, trim: true, maxlength: 140 },
    sales_channel: { type: String, required: true, trim: true, maxlength: 100 },
    region: { type: String, required: true, trim: true, maxlength: 100 },
    items: { type: [orderItemSchema], default: [] },
  },
  { timestamps: { createdAt: "created_at", updatedAt: false }, toJSON },
);
orderSchema.index({ user_id: 1, order_ref: 1 }, { unique: true });
orderSchema.index({ user_id: 1, order_date: -1 });

const expenseSchema = new mongoose.Schema(
  {
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    expense_category: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    expense_type: { type: String, enum: ["fixed", "variable"], required: true },
    amount: { type: Number, required: true, min: 0 },
    expense_date: { type: String, required: true },
    description: { type: String, default: "", maxlength: 500 },
  },
  { toJSON },
);
expenseSchema.index({ user_id: 1, expense_date: -1 });

const simulationSchema = new mongoose.Schema(
  {
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    simulation_name: { type: String, required: true, trim: true, maxlength: 120 },
    baseline_data: { type: mongoose.Schema.Types.Mixed, required: true },
    scenario_parameters: { type: mongoose.Schema.Types.Mixed, required: true },
    projected_results: { type: mongoose.Schema.Types.Mixed, required: true },
  },
  { timestamps: { createdAt: "created_at", updatedAt: false }, toJSON },
);

const uploadHistorySchema = new mongoose.Schema(
  {
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    file_name: { type: String, required: true, maxlength: 255 },
    total_records: { type: Number, required: true },
    successful_records: { type: Number, required: true },
    rejected_records: { type: Number, required: true },
    upload_status: { type: String, required: true, maxlength: 25 },
  },
  { timestamps: { createdAt: "uploaded_at", updatedAt: false }, toJSON },
);

const reportSchema = new mongoose.Schema(
  {
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    report_type: { type: String, required: true, maxlength: 35 },
    report_data: { type: mongoose.Schema.Types.Mixed, required: true },
  },
  { timestamps: { createdAt: "created_at", updatedAt: false }, toJSON },
);

export const User = mongoose.models.User || mongoose.model("User", userSchema);
export const Session =
  mongoose.models.Session || mongoose.model("Session", sessionSchema);
export const Category =
  mongoose.models.Category || mongoose.model("Category", categorySchema);
export const Product =
  mongoose.models.Product || mongoose.model("Product", productSchema);
export const Order =
  mongoose.models.Order || mongoose.model("Order", orderSchema);
export const Expense =
  mongoose.models.Expense || mongoose.model("Expense", expenseSchema);
export const Simulation =
  mongoose.models.Simulation || mongoose.model("Simulation", simulationSchema);
export const UploadHistory =
  mongoose.models.UploadHistory ||
  mongoose.model("UploadHistory", uploadHistorySchema);
export const Report =
  mongoose.models.Report || mongoose.model("Report", reportSchema);
