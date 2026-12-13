import { SaxNamespaceParser, type SaxNamespaceHandler } from "@federicocarboni/saxe";
import { CominsXlsxError } from "./errors";
const strictMain = "http://purl.oclc.org/ooxml/spreadsheetml/main";
const strictRel = "http://purl.oclc.org/ooxml/officeDocument/relationships";
export function canonicalXlsxNamespace(uri: string): string {
  if (uri === strictMain) return "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  if (uri === strictRel) return "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  return uri;
}
export function canonicalXlsxRelationship(type: string): string {
  return type.startsWith(`${strictRel}/`) ? canonicalXlsxNamespace(strictRel) + type.slice(strictRel.length) : type;
}
export type XmlNode = { local: string; uri: string; attrs: Record<string, string>; children: XmlNode[]; text: string };
/** Strict XML library owns tokenization/entities; unselected files do not retain a tree. */
function scanXlsxXml(bytes: Uint8Array, handler: Partial<SaxNamespaceHandler>): void {
  let text: string;
  try {
    const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le" : bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : "utf-8";
    text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
  } catch { throw new CominsXlsxError("INVALID_WORKBOOK"); }
  let sawRoot = false;
  const parser = new SaxNamespaceParser({
    startTag(tag, attributes, selfClosing) { sawRoot = true; handler.startTag?.(tag, attributes, selfClosing); },
    endTag(tag, selfClosing) { handler.endTag?.(tag, selfClosing); },
    text(value, cdata) { handler.text?.(value, cdata); },
  }, {
    dtd: "prohibit", incrementalText: true, maxElementDepth: 256,
    // The bounded ZIP reader owns the input budget. Avoid new vendor defaults
    // rejecting names/text that the existing Comins byte limit permits.
    maxAttributesLength: Math.max(text.length, 1), maxTextLength: Math.max(text.length, 1),
    maxNameLength: Math.max(text.length, 1), maxNamespacePrefixes: Math.max(text.length, 1),
  });
  try { parser.parse(text); } catch (error) { if (error instanceof CominsXlsxError) throw error; throw new CominsXlsxError("INVALID_WORKBOOK"); }
  if (!sawRoot) throw new CominsXlsxError("INVALID_WORKBOOK");
}
export function validateXlsxXml(bytes: Uint8Array): void { scanXlsxXml(bytes, {}); }
export function parseXlsxXml(bytes: Uint8Array, maxNodes = 1_000_000): XmlNode {
  const stack: XmlNode[] = []; let root: XmlNode | undefined; let nodes = 0;
  scanXlsxXml(bytes, {
    startTag(tag, attributes) {
      // Bound retained metadata before creating the next node.
      if (++nodes > maxNodes) throw new CominsXlsxError("LIMIT_EXCEEDED");
      const node: XmlNode = { local: tag.localName, uri: canonicalXlsxNamespace(tag.namespace ?? ""), attrs: Object.create(null) as Record<string,string>, children: [], text: "" };
      for (const [attr, value] of attributes) node.attrs[attr.namespace ? `{${canonicalXlsxNamespace(attr.namespace)}}${attr.localName}` : attr.localName] = value;
      if (stack.length) stack[stack.length-1]!.children.push(node); else root = node;
      stack.push(node);
    },
    text(value) { const node = stack[stack.length-1]; if (node) node.text += value; },
    endTag() { stack.pop(); },
  });
  return root!;
}
/** ST_Xstring: `_xHHHH_` carries code units XML cannot, and line breaks normalize to LF. */
export function decodeXlsxText(value: string): string {
  return value.replace(/_x([\da-f]{4})_/gi, (_, code: string) => String.fromCharCode(parseInt(code, 16))).replace(/\r\n/g, "\n");
}
/** Text of a string item (`si`/`is`): its own `t`, otherwise its rich-text runs. Phonetic hints are not content. */
export function xlsxItemText(item: XmlNode): string {
  const plain = child(item, "t");
  return decodeXlsxText(plain ? plain.text : children(item, "r").flatMap(run => children(run, "t")).map(node => node.text).join(""));
}
/** Streams the shared-string table and retains only the referenced items, so its size needs no node budget. */
export function readXlsxSharedStrings(bytes: Uint8Array, uri: string, wanted: ReadonlySet<number>): ReadonlyMap<number, string> {
  const result = new Map<number, string>(); const path: string[] = [];
  let index = -1; let plain: string | undefined; let rich = "";
  scanXlsxXml(bytes, {
    startTag(tag) {
      const local = canonicalXlsxNamespace(tag.namespace ?? "") === uri ? tag.localName : "";
      if (!path.length && local !== "sst") throw new CominsXlsxError("INVALID_WORKBOOK");
      path.push(local);
      if (path.length === 2 && local === "si") { index++; plain = undefined; rich = ""; }
      else if (path.length === 3 && path[1] === "si" && local === "t") plain ??= "";
    },
    text(value) {
      if (path[1] !== "si" || path[path.length-1] !== "t" || !wanted.has(index)) return;
      if (path.length === 3) plain += value; else if (path.length === 4 && path[2] === "r") rich += value;
    },
    endTag() {
      if (path.length === 2 && path[1] === "si" && wanted.has(index)) result.set(index, decodeXlsxText(plain ?? rich));
      path.pop();
    },
  });
  return result;
}
export function children(node: XmlNode, local: string, uri = node.uri): XmlNode[] { return node.children.filter(n => n.local === local && n.uri === uri); }
export function child(node: XmlNode, local: string): XmlNode | undefined { return children(node, local)[0]; }
