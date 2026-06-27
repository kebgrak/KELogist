import ExcelJS from "exceljs";

function cellValue(cell: ExcelJS.Cell): unknown {
  const v = cell.value;
  if (v === null || v === undefined) return "";
  if (typeof v === "object") {
    if ("result" in v) return (v as ExcelJS.CellFormulaValue).result ?? "";
    if ("richText" in v) return (v as ExcelJS.CellRichTextValue).richText.map((r) => r.text).join("");
    if ("text" in v) return (v as ExcelJS.CellHyperlinkValue).text;
    if (v instanceof Date) return v.toISOString();
    if ("error" in v) return "";
  }
  return v;
}

export async function readXlsxBuffer(buffer: Buffer): Promise<Record<string, unknown>[]> {
  const workbook = new ExcelJS.Workbook();
  // exceljs declares Buffer as extending ArrayBuffer but Node.js Buffer extends Uint8Array;
  // the cast is safe — exceljs accepts Node.js Buffers at runtime.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await workbook.xlsx.load(buffer as any);

  const sheet = workbook.worksheets[0];
  if (!sheet) return [];

  const headers: string[] = [];
  const firstRow = sheet.getRow(1);
  firstRow.eachCell({ includeEmpty: true }, (cell) => {
    headers.push(String(cellValue(cell) ?? ""));
  });

  const rows: Record<string, unknown>[] = [];
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    const obj: Record<string, unknown> = {};
    headers.forEach((header, idx) => {
      const cell = row.getCell(idx + 1);
      obj[header] = cellValue(cell);
    });
    rows.push(obj);
  });

  return rows;
}

export async function writeXlsxBuffer(
  data: Record<string, unknown>[],
  sheetName: string,
  colWidths?: number[],
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName);

  if (data.length === 0) {
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  const headers = Object.keys(data[0]);

  if (colWidths) {
    sheet.columns = headers.map((header, i) => ({ header, key: header, width: colWidths[i] ?? 12 }));
  } else {
    sheet.columns = headers.map((header) => ({ header, key: header, width: 12 }));
  }

  for (const row of data) {
    sheet.addRow(row);
  }

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
