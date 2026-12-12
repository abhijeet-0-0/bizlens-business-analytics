import Papa from "papaparse";
import XLSX from "xlsx";
import { Expense, Order, UploadHistory } from "../models/schemas.js";
import {
  date,
  HttpError,
  lookupKey as lookup,
  text,
} from "../middleware/http.js";
import {
  expenseColumns,
  expenseInput,
  importSales,
  saleInput,
  salesColumns,
} from "../models/records.js";

const validKinds = ["sales", "expenses"];
const duplicateKey = (row) =>
  JSON.stringify([lookup(row.order_ref), lookup(row.sku)]);
const orderSignature = (row) =>
  JSON.stringify(
    ["order_date", "customer_name", "region", "sales_channel"].map((key) =>
      lookup(row[key]),
    ),
  );
const maxRows = 6000;
const expenseKey = (row) =>
  JSON.stringify(
    expenseColumns.map((key) =>
      key === "amount" ? Number(row[key]) : lookup(row[key]),
    ),
  );

function checkWorkbook(buffer) {
  const eocd = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0 || eocd + 22 > buffer.length)
    throw new HttpError(422, "The XLSX file is not a valid workbook.");
  const count = buffer.readUInt16LE(eocd + 10);
  let cursor = buffer.readUInt32LE(eocd + 16),
    uncompressed = 0;
  if (count > 400)
    throw new HttpError(422, "This workbook has too many parts.");
  for (let index = 0; index < count; index++) {
    if (cursor + 46 > eocd || buffer.readUInt32LE(cursor) !== 0x02014b50)
      throw new HttpError(422, "The workbook archive is malformed.");
    uncompressed += buffer.readUInt32LE(cursor + 24);
    cursor +=
      46 +
      buffer.readUInt16LE(cursor + 28) +
      buffer.readUInt16LE(cursor + 30) +
      buffer.readUInt16LE(cursor + 32);
  }
  if (cursor !== eocd || uncompressed > 30 * 1024 * 1024)
    throw new HttpError(422, "The workbook expands beyond the supported size.");
}

function read(file, sheet, kind = "sales") {
  if (!file) throw new HttpError(422, "Select a CSV or XLSX file.");
  const extension = file.originalname.split(".").at(-1).toLowerCase();
  let matrix,
    sheets = [],
    selectedSheet = "";
  if (extension === "xlsx") {
    checkWorkbook(file.buffer);
    try {
      const workbook = XLSX.read(file.buffer, {
        type: "buffer",
        cellDates: true,
        sheetRows: maxRows + 2,
        cellFormula: false,
      });
      sheets = workbook.SheetNames;
      selectedSheet =
        sheet ||
        sheets.find((name) => name.toLowerCase() === kind) ||
        sheets[0];
      if (!sheets.includes(selectedSheet))
        throw new HttpError(422, "Worksheet not found.");
      const worksheet = workbook.Sheets[selectedSheet];
      if (worksheet["!ref"]) {
        const bounds = XLSX.utils.decode_range(worksheet["!ref"]);
        if (bounds.e.c - bounds.s.c + 1 > 60)
          throw new HttpError(
            422,
            "The worksheet may contain at most 60 columns.",
          );
      }
      matrix = XLSX.utils.sheet_to_json(worksheet, {
        header: 1,
        defval: "",
        blankrows: false,
        raw: true,
      });
    } catch (error) {
      if (error instanceof HttpError) throw error;
      throw new HttpError(422, "Unable to read the XLSX workbook.");
    }
  } else if (extension === "csv") {
    const source = file.buffer.toString("utf8");
    if (source.includes("\u0000") || source.includes("\uFFFD"))
      throw new HttpError(422, "Save the CSV as UTF-8 and try again.");
    const parsed = Papa.parse(source, {
      skipEmptyLines: "greedy",
      preview: maxRows + 2,
      delimiter: ",",
    });
    if (parsed.errors.length)
      throw new HttpError(
        422,
        "CSV parsing failed: " + parsed.errors[0].message,
      );
    matrix = parsed.data;
  } else throw new HttpError(422, "Only CSV and XLSX are supported.");
  if (matrix.length < 2 || matrix.length > maxRows + 1)
    throw new HttpError(
      422,
      `The file must contain a header and 1–${maxRows} data rows.`,
    );
  const headers = matrix[0].map((value) => String(value).trim());
  if (
    headers.length > 60 ||
    headers.some((value) => !value || value.length > 150) ||
    new Set(headers).size !== headers.length
  )
    throw new HttpError(
      422,
      "Column headers must be unique and nonempty (up to 60 columns).",
    );
  const rows = matrix.slice(1).map((row, index) => ({
    row: index + 2,
    wrongWidth: row.length > headers.length,
    cells: headers.map((_, position) =>
      row[position] instanceof Date
        ? row[position].toISOString().slice(0, 10)
        : String(row[position] ?? "").trim(),
    ),
  }));
  return { headers, rows, sheets, selectedSheet };
}

async function inspect(userId, file, body) {
  const kind = body.kind || "sales";
  if (!validKinds.includes(kind))
    throw new HttpError(422, "Choose sales or expenses.");
  const columns = kind === "sales" ? salesColumns : expenseColumns;
  const required = columns.filter(
    (key) => !["description", "discount_percentage"].includes(key),
  );
  const { headers, rows, sheets, selectedSheet } = read(file, body.sheet, kind);
  let mapping;
  try {
    mapping = body.mapping
      ? JSON.parse(body.mapping)
      : Object.fromEntries(
          columns.map((column) => [
            column,
            headers.find(
              (header) =>
                header.toLowerCase().replace(/[ -]+/g, "_") === column,
            ) || "",
          ]),
        );
  } catch {
    throw new HttpError(422, "Invalid column mapping.");
  }
  if (!mapping || typeof mapping !== "object" || Array.isArray(mapping))
    throw new HttpError(422, "Invalid column mapping.");
  const mapped = columns.map((key) => mapping[key]).filter(Boolean);
  const missing = required.filter((key) => !headers.includes(mapping[key]));
  if (
    mapped.some((header) => !headers.includes(header)) ||
    new Set(mapped).size !== mapped.length
  )
    missing.push("Choose a different source column for each mapped field.");
  const output = {
    headers,
    columns,
    required,
    mapping,
    sheets,
    selectedSheet,
    preview: rows.slice(0, 6).map((row) => row.cells),
    total: rows.length,
    accepted: 0,
    rejected: [],
    missing,
    records: [],
  };
  if (missing.length) return output;

  const references = new Set();
  const knownExpenses = new Set();
  if (kind === "sales") {
    const refIndex = headers.indexOf(mapping.order_ref);
    const refs = [
      ...new Set(
        rows
          .map((row) => row.cells[refIndex])
          .filter((ref) => ref && ref.length <= 80),
      ),
    ];
    for (let start = 0; start < refs.length; start += 300) {
      const existing = await Order.find(
        { user_id: userId, order_ref: { $in: refs.slice(start, start + 300) } },
        { order_ref: 1 },
      ).lean();
      for (const { order_ref } of existing) references.add(lookup(order_ref));
    }
  } else {
    const position = headers.indexOf(mapping.expense_date);
    const dates = [
      ...new Set(rows.map((row) => row.cells[position]).filter(date)),
    ];
    for (let start = 0; start < dates.length; start += 300) {
      const existing = await Expense.find({
        user_id: userId,
        expense_date: { $in: dates.slice(start, start + 300) },
      }).lean();
      for (const row of existing) knownExpenses.add(expenseKey(row));
    }
  }

  const seen = new Set();
  const signatures = new Map();
  const reject = (row, message) => output.rejected.push({ row, message });
  for (const row of rows) {
    const raw = Object.fromEntries(
      columns.map((key) => [
        key,
        row.cells[headers.indexOf(mapping[key])] ?? "",
      ]),
    );
    try {
      if (row.wrongWidth)
        throw new HttpError(422, "Row contains more cells than the header.");
      const clean = kind === "sales" ? saleInput(raw) : expenseInput(raw);
      const unique = kind === "sales" ? duplicateKey(clean) : expenseKey(clean);
      if (seen.has(unique))
        throw new HttpError(422, "Duplicate record in this file.");
      if (kind === "sales") {
        const ref = lookup(clean.order_ref);
        if (references.has(ref))
          throw new HttpError(
            422,
            "Order reference already exists in this workspace.",
          );
        const sig = orderSignature(clean);
        if (signatures.has(ref) && signatures.get(ref) !== sig)
          throw new HttpError(
            422,
            "Items in one order must share the same date, customer, city and channel.",
          );
        signatures.set(ref, sig);
      } else if (knownExpenses.has(unique)) {
        throw new HttpError(
          422,
          "This expense already exists in the workspace.",
        );
      }
      seen.add(unique);
      output.records.push(clean);
    } catch (error) {
      if (!(error instanceof HttpError)) throw error;
      reject(row.row, error.message);
    }
  }
  output.accepted = output.records.length;
  return output;
}

const publicResult = ({ records: _records, ...result }) => result;

export async function previewImport(userId, file, body) {
  return publicResult(await inspect(userId, file, body));
}

export async function commitImport(userId, file, body) {
  const result = await inspect(userId, file, body);
  if (result.missing.length)
    throw new HttpError(422, "Complete your column mapping before importing.");
  if (result.accepted) {
    if ((body.kind || "sales") === "sales") {
      await importSales(userId, result.records);
    } else {
      const items = result.records.map((row) => ({
        user_id: userId,
        expense_date: row.expense_date,
        expense_category: row.expense_category,
        expense_type: row.expense_type,
        amount: row.amount,
        description: row.description,
      }));
      for (let start = 0; start < items.length; start += 500) {
        await Expense.insertMany(items.slice(start, start + 500));
      }
    }
  }
  const status = !result.accepted
    ? "rejected"
    : result.rejected.length
      ? "partial"
      : "completed";
  const fileName = text(file.originalname.slice(0, 255), 255, "Filename");
  await UploadHistory.create({
    user_id: userId,
    file_name: fileName,
    total_records: result.total,
    successful_records: result.accepted,
    rejected_records: result.rejected.length,
    upload_status: status,
  });
  return { ...publicResult(result), status };
}
