import Papa from "papaparse";
import XLSX from "xlsx";
import PDFDocument from "pdfkit";
import { analytics } from "./analytics.js";
import { exportRows } from "../models/records.js";
import { HttpError } from "../middleware/http.js";

export const reportTypes = {
  business: "Business performance",
  sales: "Sales performance",
  products: "Product profitability",
  expenses: "Expense performance",
  scenario: "Scenario analysis",
};
export function simulationReport(name, result, currency) {
  const fields = [
    "revenue",
    "expenses",
    "gross",
    "profit",
    "margin",
    "breakEven",
  ];
  const rows = fields.map((field) => ({
    metric: field,
    current: result.baseline.current[field],
    base: result.base[field],
    best: result.best[field],
    worst: result.worst[field],
  }));
  return {
    title: name,
    summary: result.assumption,
    currency,
    range: result.baseline.range,
    rows,
  };
}
export async function buildReport(user, type, filters) {
  if (type === "products") {
    const { products, range } = await analytics("products", user.id, filters);
    return {
      title: reportTypes[type],
      range,
      currency: user.currency,
      summary: `${products.length} products recorded sales. ${products.filter((row) => row.gross < 0).length} generated a gross loss.`,
      rows: products.map((row) => ({
        product: row.label,
        category: row.category,
        units: row.units,
        revenue: row.revenue,
        cogs: row.cogs,
        gross_profit: row.gross,
        margin_pct: row.margin,
      })),
    };
  }
  const { current, range, trend, expenseScope } = await analytics(
    type === "expenses"
      ? "profitability"
      : type === "sales"
        ? "sales"
        : "overview",
    user.id,
    filters,
  );
  const display = (value) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: user.currency,
      maximumFractionDigits: 0,
    }).format(value);
  const rows =
    type === "expenses"
      ? await exportRows("expenses", user.id, range)
      : trend.map(
          ({ label, revenue, cogs, operating, profit, orders, aov }) => ({
            period: label,
            revenue,
            cogs,
            operating,
            profit,
            orders,
            aov,
          }),
        );
  return {
    title: reportTypes[type],
    range,
    currency: user.currency,
    summary: `${current.orders} orders produced ${display(current.revenue)} in revenue and ${display(current.profit)} in net profit. ${expenseScope}`,
    rows,
  };
}
export function download(
  res,
  report,
  format,
  name,
  columns = Object.keys(report.rows[0] || {}),
) {
  const filename =
    name.replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 85) || "bizlens";
  if (!["csv", "xlsx", "pdf"].includes(format))
    throw new HttpError(422, "Choose CSV, XLSX or PDF.");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${filename}.${format}"`,
  );
  if (format === "csv") {
    const readable = columns.length
      ? Papa.unparse(report.rows, { columns, escapeFormulae: true })
      : "";
    return res.type("text/csv").send("\uFEFF" + readable);
  }
  if (format === "xlsx") {
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.json_to_sheet(report.rows, { header: columns }),
      "Data",
    );
    if (report.summary)
      XLSX.utils.book_append_sheet(
        workbook,
        XLSX.utils.aoa_to_sheet([
          [report.title],
          [report.summary],
          [report.range?.from, report.range?.to],
          [report.currency],
        ]),
        "Summary",
      );
    return res
      .type("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
      .send(XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }));
  }
  const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: 44 });
  const pdfText = (value) =>
    String(value ?? "—")
      .replaceAll("₹", "INR ")
      .replaceAll("€", "EUR ")
      .replaceAll("£", "GBP ");
  doc.on("error", (error) => res.destroy(error));
  res.type("application/pdf");
  doc.pipe(res);
  doc.fillColor("#137d61").fontSize(11).text("BIZLENS  /  ANALYTICS REPORT");
  doc.moveDown().fillColor("#202838").fontSize(26).text(report.title);
  doc
    .moveDown(0.6)
    .fontSize(11)
    .text(
      `${report.range?.from || ""} – ${report.range?.to || ""}  |  ${report.currency || ""}`,
    );
  doc.moveDown().text(pdfText(report.summary || ""));
  doc.moveDown(1.4);
  if (columns.length) {
    const cell = (doc.page.width - 88) / columns.length;
    const draw = (values, header) => {
      const y = doc.y;
      if (header) doc.rect(44, y, doc.page.width - 88, 24).fill("#edf5f1");
      doc.fillColor("#202838").fontSize(9);
      values.forEach((value, index) => {
        doc.text(pdfText(value), 47 + cell * index, y + 6, {
          width: cell - 7,
          height: 16,
          ellipsis: true,
          lineBreak: false,
        });
      });
      doc.y = y + 24;
      doc.x = 44;
    };
    draw(columns, true);
    for (const row of report.rows) {
      if (doc.y > doc.page.height - 72) {
        doc.addPage();
        draw(columns, true);
      }
      draw(
        columns.map((key) => row[key]),
        false,
      );
    }
  } else doc.text("No matching records.");
  doc.end();
}
