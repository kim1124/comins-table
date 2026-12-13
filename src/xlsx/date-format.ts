/** Spreadsheet date/time number formats (ECMA-376 18.8.30). Only what import needs to turn a serial into text. */
const DAY = 86_400_000;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const GENERAL = /^general/i;
const ELAPSED = /^\[[hms]*\]$/i;
const MERIDIEM = /^(?:A\/P|AM\/PM|上午\/下午)/i;
const LITERALS = ",$-+/():!^&'~{}<>=€acfijklopqrtuvwxzP ";
/** Implied format codes; a workbook may omit them from numFmts. */
const BUILTIN: Readonly<Record<number, string>> = {
  15: "d-mmm-yy", 16: "d-mmm", 17: "mmm-yy", 18: "h:mm AM/PM", 19: "h:mm:ss AM/PM", 20: "h:mm", 21: "h:mm:ss", 22: "m/d/yy h:mm",
  27: "m/d/yy", 28: "m/d/yy", 29: "m/d/yy", 30: "m/d/yy", 31: "m/d/yy", 32: "h:mm:ss", 33: "h:mm:ss", 34: "h:mm:ss", 35: "h:mm:ss", 36: "m/d/yy",
  45: "mm:ss", 46: "[h]:mm:ss", 47: "mmss.0",
  50: "m/d/yy", 51: "m/d/yy", 52: "m/d/yy", 53: "m/d/yy", 54: "m/d/yy", 55: "m/d/yy", 56: '"上午/下午 "hh"時"mm"分"ss"秒 "', 57: "m/d/yy", 58: "m/d/yy",
  71: "m/d/yy", 72: "m/d/yy", 73: "d-mmm-yy", 74: "d-mmm", 75: "mmm-yy", 76: "h:mm", 77: "h:mm:ss", 78: "m/d/yy h:mm", 79: "mm:ss", 80: "[h]:mm:ss", 81: "mmss.0",
};
/** Built-in number, currency, fraction, exponent, and text formats. Import only needs to know they are not dates. */
const isNumberId = (id: number) => id >= 1 && id <= 13 || id >= 37 && id <= 44 || id === 48 || id === 49 || id >= 59 && id <= 70;
export function xlsxFormatCode(id: number, custom: ReadonlyMap<number, string>): string {
  return (id === 0 ? undefined : custom.get(id)) ?? BUILTIN[id] ?? (isNumberId(id) ? "0" : "General");
}
type DateParts = { serialDay: number; year: number; month: number; day: number; weekday: number; hour: number; minute: number; second: number; fraction: number };
function calendar(serialDay: number, date1904: boolean): Pick<DateParts, "serialDay" | "year" | "month" | "day" | "weekday"> {
  const day = serialDay + (date1904 ? 1462 : 0);
  // The 1900 system contains a nonexistent February 29 and displays serial 0 as January 0.
  if (day === 60) return { serialDay, year: 1900, month: 2, day: 29, weekday: 3 };
  if (day === 0) return { serialDay, year: 1900, month: 1, day: 0, weekday: 6 };
  const date = new Date(Date.UTC(1899, 11, day < 60 ? 31 : 30) + day * DAY);
  return { serialDay, year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate(), weekday: (day + 6) % 7 };
}
/** Spreadsheets keep 15 significant digits; the rest is binary noise that would shift a second. */
function significant(value: number): number {
  const [mantissa = "0", exponent] = value.toPrecision(16).split("e");
  return Number(mantissa.slice(0, mantissa.startsWith("0.") ? 17 : 16) + (exponent ? `e${exponent}` : ""));
}
export function parseXlsxDateSerial(value: number, date1904: boolean): DateParts | undefined {
  if (!(value >= 0) || value > 2_958_465) return undefined;
  const serial = significant(value);
  let serialDay = Math.floor(serial);
  const seconds = 86_400 * (serial - serialDay);
  let whole = Math.floor(seconds);
  let fraction = seconds - whole;
  if (fraction < 1e-6) fraction = 0;
  if (fraction > 0.9999) { fraction = 0; if (++whole === 86_400) { whole = 0; serialDay++; } }
  return { ...calendar(serialDay, date1904), hour: Math.floor(whole / 3600), minute: Math.floor(whole / 60) % 60, second: whole % 60, fraction };
}
/** Splits positive;negative;zero;text sections outside quotes and escapes. */
function sections(format: string): string[] {
  const result: string[] = []; let quoted = false; let start = 0;
  for (let i = 0; i < format.length; i++) {
    const c = format[i];
    if (c === '"') quoted = !quoted;
    else if (c === "_" || c === "*" || c === "\\") i++;
    else if (c === ";" && !quoted) { result.push(format.slice(start, i)); start = i + 1; }
  }
  if (quoted) throw new Error("Unterminated number format");
  result.push(format.slice(start));
  return result;
}
type Token = { kind: "literal" | "field" | "elapsed" | "meridiem" | "fraction" | "number" | "general" | "value"; text: string };
function tokenize(format: string): Token[] {
  const tokens: Token[] = []; let dated = false;
  const add = (kind: Token["kind"], text: string) => { tokens.push({ kind, text }); };
  for (let i = 0; i < format.length;) {
    const c = format[i]!; const rest = format.slice(i);
    const meridiem = MERIDIEM.exec(rest)?.[0];
    if (c === '"') { const end = format.indexOf('"', i + 1); if (end < 0) throw new Error("Unterminated number format"); add("literal", format.slice(i + 1, end)); i = end + 1; }
    else if (c === "\\") { add("literal", format[i + 1] ?? ""); i += 2; }
    else if (c === "_") { add("literal", " "); i += 2; }
    else if (c === "*") { const fill = format[i + 1] ?? ""; if (!' *"'.includes(fill)) add("literal", fill); i += 2; }
    else if (c === "[") {
      const end = format.indexOf("]", i); if (end < 0) throw new Error("Unterminated number format");
      const block = format.slice(i, end + 1); i = end + 1;
      if (ELAPSED.test(block)) { add("elapsed", block.toLowerCase()); dated = true; }
      else if (block.includes("$")) { const symbol = /\$([^-\[\]]*)/.exec(block)![1]!; if (symbol) add("literal", symbol); }
    }
    else if (meridiem) { add("meridiem", meridiem); i += meridiem.length; dated = true; }
    else if (GENERAL.test(rest)) { add("general", ""); i += 7; }
    else if (/[bdeghmsy]/i.test(c)) {
      // B1/B2 select a calendar; Hijri is not supported.
      if (/^b[12]/i.test(rest)) { if (rest[1] === "2") throw new Error("Unsupported calendar"); i += 2; dated = true; continue; }
      const run = new RegExp(`^${c}+`, "i").exec(rest)![0];
      add("field", run.toLowerCase()); i += run.length; dated = true;
    }
    else if (c === "." && dated) { const run = /^\.0*/.exec(rest)![0]; add(run === "." ? "literal" : "fraction", run); i += run.length; }
    else if (c === "@") { add("value", c); i++; }
    else if (/[0#?.%]/.test(c)) { const run = /^[0#?.,%E+-]+/.exec(rest)![0]; add("number", run); i += run.length; }
    else if (/[1-9]/.test(c)) { const run = /^\d+/.exec(rest)![0]; add("literal", run); i += run.length; }
    else if (LITERALS.includes(c)) { add("literal", c); i++; }
    else throw new Error("Unsupported number format");
  }
  return tokens;
}
const isDateToken = (token: Token) => token.kind === "field" || token.kind === "elapsed" || token.kind === "meridiem";
/** True when any section displays the serial as a date, time, or elapsed time. */
export function isXlsxDateFormat(format: string): boolean {
  // Read leniently: a malformed code must reach the formatter and fail there, not silently become a number.
  const plain = format.replace(/"[^"]*(?:"|$)|\\.?|_.?|\*.?/gs, "");
  for (const [block] of plain.matchAll(/\[[^\]]*\]?/g)) if (ELAPSED.test(block)) return true;
  return /[bdeghmsy]|A\/P|上午\/下午/i.test(plain.replace(/\[[^\]]*\]?/g, "").replace(/general/gi, "").replace(/[0#][0#?.,E+%-]*/g, ""));
}
function chooseSection(format: string, value: number): string {
  const parts = sections(format);
  if (parts.length > 4) throw new Error("Invalid number format");
  if (parts.length < 4 && parts.at(-1)!.includes("@")) parts.pop();
  const [first = "General", second = first, third = first] = parts;
  const condition = (source: string) => {
    const section = source.replace(/"[^"]*"|\\./gs, "");
    const match = /\[(=|>=?|<[>=]?)(-?\d+(?:\.\d*)?(?:E[+-]?\d+)?)\]/i.exec(section);
    if (!match && /\[[<>=]/.test(section)) throw new Error("Invalid number format condition");
    return match;
  };
  const a = condition(first); const b = condition(second);
  if (!a && !b) return value > 0 ? first : value < 0 ? second : third;
  const matches = (match: RegExpExecArray | null) => {
    if (!match) return false;
    const limit = Number(match[2]);
    switch (match[1]) {
      case "=": return value === limit;
      case ">": return value > limit;
      case "<": return value < limit;
      case "<>": return value !== limit;
      case ">=": return value >= limit;
      default: return value <= limit;
    }
  };
  return matches(a) ? first : matches(b) ? second : a && b ? third : second;
}
/** Numeric sections beside date sections, such as `yyyy-mm-dd;;0`, support plain digit placeholders. */
function formatNumber(pattern: string, value: number): string {
  const match = /^([0#,]*?)(,*)(?:\.([0#]*)(,*))?(%*)$/.exec(pattern);
  if (!match) throw new Error("Unsupported number format");
  // Each comma after the last digit divides by one thousand.
  const [, integer = "", before = "", decimals = "", after = "", percent = ""] = match;
  const thousands = before.length + after.length;
  const scale = 10 ** decimals.length;
  const fixed = (Math.round(significant(value * 100 ** percent.length / 1000 ** thousands * scale)) / scale).toFixed(decimals.length).split(".");
  let digits = fixed[0] === "0" ? "" : fixed[0]!;
  digits = digits.padStart(integer.replace(/[^0]/g, "").length, "0");
  if (integer.includes(",")) digits = digits.replace(/\B(?=(?:\d{3})+$)/g, ",");
  let fraction = fixed[1] ?? "";
  const required = decimals.lastIndexOf("0") + 1;
  while (fraction.length > required && fraction.endsWith("0")) fraction = fraction.slice(0, -1);
  return digits + (pattern.includes(".") ? `.${fraction}` : "") + percent;
}
/** General shows at most 11 characters, including the decimal point. */
function generalNumber(value: number): string {
  if (Number.isInteger(value)) return String(value);
  const fixed = value.toFixed(12).replace(/0+$/, "");
  if (value >= 1e-9 && fixed.length <= 11) return fixed;
  if (value < 1e-4) {
    const [mantissa = "0", exponent = "0"] = value.toExponential(5).split("e-");
    return `${Number(mantissa)}E-${exponent.padStart(2, "0")}`;
  }
  return String(Number(value >= 1 ? value.toPrecision(10) : value.toFixed(9)));
}
const pad = (value: number, width: number) => String(value).padStart(width, "0");
function field(text: string, parts: DateParts, minutes: boolean, twelveHour: boolean): string {
  const unit = text[0]; const width = text.length;
  switch (unit) {
    case "y": case "b": case "e": {
      const year = parts.year + (unit === "b" ? 543 : 0);
      return unit === "e" ? String(year) : width <= 2 ? pad(year % 100, 2) : pad(year % 10_000, 4);
    }
    case "m": {
      if (minutes) { if (width > 2) throw new Error("Invalid minute format"); return pad(parts.minute, width); }
      const name = MONTHS[parts.month - 1]!;
      return width <= 2 ? pad(parts.month, width) : width === 3 ? name.slice(0, 3) : width === 5 ? name[0]! : name;
    }
    case "d": { const name = WEEKDAYS[parts.weekday]!; return width <= 2 ? pad(parts.day, width) : width === 3 ? name.slice(0, 3) : name; }
    case "h": if (width > 2) throw new Error("Invalid hour format"); return pad(twelveHour ? (parts.hour + 11) % 12 + 1 : parts.hour, width);
    case "s": if (width > 2) throw new Error("Invalid second format"); return pad(parts.second, width);
    // "g" (era name) is omitted: the year is already Gregorian.
    default: return "";
  }
}
export function formatXlsxDate(format: string, value: number, date1904: boolean): string {
  const section = chooseSection(format, value);
  const tokens = tokenize(section);
  if (!tokens.some(isDateToken)) {
    // One value split over several placeholders (`000-00`, `0/0`) needs digit distribution; never repeat the value.
    if (tokens.filter(token => token.kind === "number").length > 1) throw new Error("Unsupported number format");
    return tokens.map(token => token.kind === "number" ? formatNumber(token.text, value) : token.kind === "general" ? generalNumber(value) : token.kind === "value" ? String(value) : token.text).join("");
  }
  if (tokens.some(token => token.kind === "number" || token.kind === "general" || token.kind === "value")) throw new Error("Unsupported number format");
  const parsed = parseXlsxDateSerial(value, date1904); if (!parsed) return "";
  // "m" means minutes after an hour or before a second, otherwise months.
  const minutes = new Set<Token>(); let previous = "";
  for (const token of tokens) if (isDateToken(token)) {
    const unit = token.kind === "elapsed" ? token.text[1]! : token.kind === "meridiem" ? "a" : token.text[0]!;
    if (token.kind === "field" && unit === "m" && previous === "h") { minutes.add(token); previous = "M"; } else previous = unit;
  }
  let next = "";
  for (const token of [...tokens].reverse()) {
    if (token.kind === "fraction") next = "s";
    else if (token.kind === "field") { if (token.text[0] !== "m") next = token.text[0]!; else if (next === "s") minutes.add(token); else if (minutes.has(token)) next = "M"; }
  }
  const has = (unit: string) => tokens.some(token => (token.kind === "field" || token.kind === "elapsed") && token.text.includes(unit) && (token.kind === "elapsed" || unit !== "m" || minutes.has(token)));
  const places = Math.max(0, ...tokens.map(token => token.kind === "fraction" ? token.text.length - 1 : 0));
  if (places > 3) throw new Error("Unsupported fractional seconds");
  let parts = parsed; let sub = 0;
  // Round once at the displayed precision, then carry through the clock and calendar.
  if (places || has("s") || has("h") || has("m")) {
    const scale = 10 ** places;
    let ticks = Math.round(parts.fraction * scale); let total = parts.hour * 3600 + parts.minute * 60 + parts.second;
    if (ticks === scale) { ticks = 0; total++; }
    sub = ticks;
    const carry = total >= 86_400; if (carry) total -= 86_400;
    parts = { ...(carry ? calendar(parts.serialDay + 1, date1904) : parts), hour: Math.floor(total / 3600), minute: Math.floor(total / 60) % 60, second: total % 60, fraction: 0 };
    if (parts.year > 9999) throw new Error("Date is out of range");
  }
  const twelveHour = tokens.some(token => token.kind === "meridiem");
  return tokens.map(token => {
    if (token.kind === "field") return field(token.text, parts, minutes.has(token), twelveHour);
    if (token.kind === "fraction") return places ? `.${pad(sub, places).slice(0, token.text.length - 1)}` : "";
    if (token.kind === "meridiem") {
      const [am = "", pm = ""] = token.text.split("/"); const label = parts.hour >= 12 ? pm : am;
      return token.text.length === 5 ? label.toUpperCase() : label;
    }
    if (token.kind === "elapsed") {
      const unit = token.text[1]; const width = token.text.length - 2;
      if (width < 1 || width > 2 || token.text[width] !== unit) throw new Error("Invalid elapsed time format");
      const hours = parts.serialDay * 24 + parts.hour;
      return pad(unit === "h" ? hours : unit === "m" ? hours * 60 + parts.minute : (hours * 60 + parts.minute) * 60 + parts.second, width);
    }
    return token.text;
  }).join("");
}
