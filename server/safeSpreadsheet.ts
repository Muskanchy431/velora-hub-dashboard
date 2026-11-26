import zlib from "zlib";
import * as XLSX from "xlsx";

export type SafeSpreadsheetRow = Record<string, unknown>;

const BLOCKED_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const MAX_XLSX_ENTRIES = 300;
const MAX_XLSX_UNCOMPRESSED_BYTES = 100_000_000;
const MAX_XLSX_CONTROL_XML_BYTES = 5_000_000;
const MAX_XLS_BYTES = 30_000_000;
const MAX_FORMAT_CODE_LEN = 256;

export function sanitizeSpreadsheetRow(raw: unknown): SafeSpreadsheetRow {
  const safe: SafeSpreadsheetRow = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return safe;
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (BLOCKED_KEYS.has(key)) continue;
    Object.defineProperty(safe, key, {
      value: val,
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }
  return safe;
}

function buildUniqueHeaders(rawHeaders: unknown[]): Array<string | null> {
  const counts: Record<string, number> = Object.create(null);
  let emptyIdx = 0;

  return rawHeaders.map(cell => {
    const trimmed = String(cell ?? "").trim();
    const base = trimmed || (emptyIdx++ === 0 ? "__EMPTY" : `__EMPTY_${emptyIdx - 1}`);
    if (BLOCKED_KEYS.has(base)) return null;

    const existing = counts[base] || 0;
    if (!existing) {
      counts[base] = 1;
      return base;
    }
    let candidate = `${base}_${existing}`;
    let counter = existing;
    while (counts[candidate]) {
      counter += 1;
      candidate = `${base}_${counter}`;
    }
    counts[base] = counter + 1;
    counts[candidate] = 1;
    return BLOCKED_KEYS.has(candidate) ? null : candidate;
  });
}

function rowsFromMatrix(matrix: unknown[][], maxRows: number): SafeSpreadsheetRow[] {
  if (!matrix.length) return [];
  // Find first non-empty header row
  const headerRowIdx = matrix.findIndex(r => Array.isArray(r) && r.some(v => String(v ?? "").trim() !== ""));
  if (headerRowIdx < 0) return [];

  const headers = buildUniqueHeaders(matrix[headerRowIdx]);
  const rows: SafeSpreadsheetRow[] = [];

  for (let i = headerRowIdx + 1; i < matrix.length && rows.length < maxRows; i++) {
    const rawRow = matrix[i];
    if (!Array.isArray(rawRow)) continue;
    let hasValue = false;
    const obj: SafeSpreadsheetRow = {};

    for (let c = 0; c < headers.length; c++) {
      const key = headers[c];
      if (!key) continue;
      const val = c < rawRow.length ? rawRow[c] : "";
      if (val !== "" && val !== null && val !== undefined && String(val).trim() !== "") {
        hasValue = true;
      }
      Object.defineProperty(obj, key, {
        value: val ?? "",
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }

    if (hasValue) rows.push(obj);
  }

  return rows;
}

function detectDelimiter(text: string, extension: string): string {
  if (extension === "tsv") return "\t";
  let firstLine = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (!inQuotes && (ch === "\n" || ch === "\r")) {
      if (firstLine.trim().length > 0) break;
      continue;
    }
    firstLine += ch;
  }

  const candidates = [",", ";", "\t", "|"];
  let best = ",";
  let bestCount = -1;
  for (const delim of candidates) {
    let count = 0;
    inQuotes = false;
    for (let i = 0; i < firstLine.length; i++) {
      const ch = firstLine[i];
      if (ch === '"') inQuotes = !inQuotes;
      else if (!inQuotes && ch === delim) count++;
    }
    if (count > bestCount) {
      bestCount = count;
      best = delim;
    }
  }
  return bestCount > 0 ? best : ",";
}

function parseDelimitedText(buffer: Buffer, extension: string, maxRows: number): SafeSpreadsheetRow[] {
  const isUtf16Le = buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe;
  const text = isUtf16Le
    ? buffer.subarray(2).toString("utf16le").replace(/^\uFEFF/, "")
    : buffer.toString("utf-8").replace(/^\uFEFF/, "");
  if (text.includes("\u0000")) {
    throw new Error("Invalid text dataset: binary or unsupported encoding detected. Please upload a valid UTF-8 CSV, TSV, or spreadsheet file.");
  }
  const delimiter = detectDelimiter(text, extension);

  const matrix: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.some(cell => cell.trim() !== "")) {
        matrix.push(row);
        if (matrix.length > maxRows + 1) break;
      }
      row = [];
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some(cell => cell.trim() !== "") && matrix.length <= maxRows + 1) {
      matrix.push(row);
    }
  }

  return rowsFromMatrix(matrix, maxRows);
}

function readZipEntryUtf8(
  buffer: Buffer,
  localHeaderOffset: number,
  compMethod: number,
  compSize: number,
  uncompSize: number
): string | null {
  if (localHeaderOffset + 30 > buffer.length) return null;
  if (buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) return null;
  const lfhNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
  const lfhExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
  const dataStart = localHeaderOffset + 30 + lfhNameLen + lfhExtraLen;
  const dataEnd = dataStart + compSize;
  if (dataEnd > buffer.length || uncompSize > MAX_XLSX_CONTROL_XML_BYTES) return null;

  const slice = buffer.subarray(dataStart, dataEnd);
  if (compMethod === 0) return slice.toString("utf-8");
  if (compMethod === 8) {
    return zlib.inflateRawSync(slice, { maxOutputLength: MAX_XLSX_CONTROL_XML_BYTES }).toString("utf-8");
  }
  return null;
}

function validateXlsxZipBuffer(buffer: Buffer) {
  if (buffer.length < 22) {
    throw new Error("Invalid .xlsx file: archive is empty or truncated.");
  }
  // Must start with PKZIP signature (blocks XML/HTML/XLML/RTF content smuggling)
  if (buffer[0] !== 0x50 || buffer[1] !== 0x4b || buffer[2] !== 0x03 || buffer[3] !== 0x04) {
    throw new Error("Invalid .xlsx file signature. Expected a valid OpenXML ZIP workbook.");
  }

  const minOffset = Math.max(0, buffer.length - 65557);
  let eocdOffset = -1;
  for (let pos = buffer.length - 22; pos >= minOffset; pos--) {
    if (buffer.readUInt32LE(pos) === 0x06054b50) {
      eocdOffset = pos;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error("Invalid .xlsx archive structure.");
  }

  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  const cdSize = buffer.readUInt32LE(eocdOffset + 12);
  const cdOffset = buffer.readUInt32LE(eocdOffset + 16);

  if (totalEntries === 0 || totalEntries > MAX_XLSX_ENTRIES) {
    throw new Error(`Unsafe .xlsx archive: entry count (${totalEntries}) exceeds limit (${MAX_XLSX_ENTRIES}).`);
  }
  if (cdOffset + cdSize > eocdOffset) {
    throw new Error("Invalid .xlsx central directory bounds.");
  }

  let cursor = cdOffset;
  let totalUncompressed = 0;

  for (let idx = 0; idx < totalEntries && cursor + 46 <= eocdOffset; idx++) {
    if (buffer.readUInt32LE(cursor) !== 0x02014b50) {
      throw new Error("Corrupted .xlsx central directory header.");
    }
    const compMethod = buffer.readUInt16LE(cursor + 10);
    const compSize = buffer.readUInt32LE(cursor + 20);
    const uncompSize = buffer.readUInt32LE(cursor + 24);
    const nameLen = buffer.readUInt16LE(cursor + 28);
    const extraLen = buffer.readUInt16LE(cursor + 30);
    const commentLen = buffer.readUInt16LE(cursor + 32);
    const localHeaderOffset = buffer.readUInt32LE(cursor + 42);

    if (uncompSize === 0xffffffff || compSize === 0xffffffff) {
      throw new Error("Unsupported Zip64 structure in uploaded .xlsx file.");
    }
    totalUncompressed += uncompSize;
    if (totalUncompressed > MAX_XLSX_UNCOMPRESSED_BYTES) {
      throw new Error("Uploaded .xlsx archive exceeds maximum safe uncompressed size limit.");
    }

    const entryName = buffer.subarray(cursor + 46, cursor + 46 + nameLen).toString("utf-8");
    if (
      entryName.includes("..") ||
      BLOCKED_KEYS.has(entryName) ||
      entryName.split("/").some(seg => BLOCKED_KEYS.has(seg))
    ) {
      throw new Error("Unsafe entry path detected inside .xlsx archive.");
    }

    const lowerName = entryName.toLowerCase();
    if (lowerName === "xl/workbook.xml" || lowerName === "xl/styles.xml") {
      if (uncompSize > MAX_XLSX_CONTROL_XML_BYTES) {
        throw new Error(`Workbook metadata '${entryName}' exceeds safe size limit.`);
      }
      const xml = readZipEntryUtf8(buffer, localHeaderOffset, compMethod, compSize, uncompSize);
      if (xml) {
        if (lowerName === "xl/workbook.xml") {
          const sheetRe = /<sheet\b[^>]*\bname=["']([^"']*)["']/gi;
          let match: RegExpExecArray | null;
          while ((match = sheetRe.exec(xml)) !== null) {
            if (BLOCKED_KEYS.has(match[1].trim())) {
              throw new Error("Unsafe worksheet name blocked during .xlsx inspection.");
            }
          }
        }
        if (lowerName === "xl/styles.xml") {
          const fmtRe = /\bformatCode=["']([^"']*)["']/gi;
          let match: RegExpExecArray | null;
          while ((match = fmtRe.exec(xml)) !== null) {
            if (match[1].length > MAX_FORMAT_CODE_LEN) {
              throw new Error("Unsafe excessive formatCode string blocked inside .xlsx styles.");
            }
          }
        }
      }
    }

    cursor += 46 + nameLen + extraLen + commentLen;
  }
}

function validateXlsCfbBuffer(buffer: Buffer) {
  if (buffer.length > MAX_XLS_BYTES) {
    throw new Error("Legacy .xls files are capped at 30 MB for security.");
  }
  const cfbMagic = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
  if (buffer.length < cfbMagic.length || !cfbMagic.every((b, i) => buffer[i] === b)) {
    throw new Error("Invalid .xls file signature. Expected a valid binary Excel 97-2003 workbook.");
  }
}

export function parseSpreadsheetSafely(
  fileName: string,
  buffer: Buffer,
  options: { maxRows?: number; allowedExtensions?: string[] } = {}
): SafeSpreadsheetRow[] {
  const extension = fileName.toLowerCase().split(".").pop() ?? "";
  const allowed = options.allowedExtensions ?? ["csv", "xlsx", "xls", "tsv", "txt", "json"];
  if (!allowed.includes(extension)) {
    throw new Error(`Supported formats: ${allowed.map(e => `.${e}`).join(", ")}`);
  }
  const maxRows = options.maxRows ?? 100_000;

  if (extension === "json") {
    try {
      const text = buffer.toString("utf-8").replace(/^\uFEFF/, "");
      const parsed = JSON.parse(text);
      const rawRows = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.data)
        ? parsed.data
        : Array.isArray(parsed?.rows)
        ? parsed.rows
        : [parsed];
      return rawRows.slice(0, maxRows).map(sanitizeSpreadsheetRow);
    } catch (e: any) {
      throw new Error(`Invalid JSON dataset format: ${e.message}`);
    }
  }

  if (extension === "csv" || extension === "tsv" || extension === "txt") {
    return parseDelimitedText(buffer, extension, maxRows);
  }

  if (extension === "xlsx") {
    validateXlsxZipBuffer(buffer);
  } else if (extension === "xls") {
    validateXlsCfbBuffer(buffer);
  }

  try {
    const workbook = XLSX.read(buffer, {
      type: "buffer",
      raw: true,
      cellFormula: false,
      cellHTML: false,
      cellNF: false,
      cellStyles: false,
      WTF: false,
      sheetRows: maxRows + 5,
    });
    const firstSheet = workbook.SheetNames[0];
    if (!firstSheet || BLOCKED_KEYS.has(firstSheet)) {
      throw new Error("The uploaded spreadsheet does not contain a valid worksheet.");
    }
    // Array-mode (header: 1) avoids SheetJS writing header keys directly onto plain `{}` objects
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[firstSheet], {
      header: 1,
      raw: true,
      defval: "",
    });
    return rowsFromMatrix(matrix, maxRows);
  } catch (e: any) {
    throw new Error(`Failed to parse spreadsheet: ${e.message || "Invalid file format"}`);
  }
}
