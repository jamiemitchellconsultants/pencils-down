// The service registry contract and its check (ADR 0017): the fields of a registered service and
// their levels, the two schemas, and the command service teams and registry maintainers run.
// Both editions hold this module. It makes no network request, and imports only the catalog
// contract's schema interpreter.

import { readFileSync } from "node:fs";
import { MAX_BYTES, validateSchema } from "./feature-catalog-contract.mjs";

export { MAX_BYTES };

export const SUPPORTED_MAJOR = 1;
export const CONTRACT_VERSION = "1.0.0";
export const SERVICE_STATUSES = ["proposed", "live", "deprecated"];
export const INTERFACE_TYPES = ["openapi", "asyncapi", "graphql", "grpc", "other"];
export const MAX_SERVICES = 1000;

// The fields of a registered service, by level (02-behaviours.md, "Service fields").
export const MUST_FIELDS = ["id", "name", "purpose", "capabilities", "status", "owner", "accessRequest", "interface"];
export const SHOULD_FIELDS = ["callers", "dataClassification", "localRun"];
export const DEPRECATED_FIELDS = ["replacement", "endDate"];
export const MAY_FIELDS = ["agentNotes", "entities"];
// Fields a registry adds to each service in a snapshot.
export const SNAPSHOT_FIELDS = ["repo", "interfaceVersion", "specLink", "stale"];

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const nonEmpty = (value) => typeof value === "string" && value.trim() !== "";
const isDate = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
const isHttpsLink = (value) => typeof value === "string" && /^https:\/\/[^/\s]+(\/\S*)?$/.test(value);
const isTextList = (value, { minItems = 0 } = {}) => Array.isArray(value) && value.length >= minItems && value.every(nonEmpty);

// How each field's shape is checked, and how the check describes the shape it expected.
const SHAPES = {
  name: [nonEmpty, "text"],
  purpose: [nonEmpty, "text"],
  capabilities: [(v) => isTextList(v, { minItems: 1 }), "a non-empty list of text"],
  status: [nonEmpty, "text"],
  owner: [isObject, "an object with team and contact"],
  accessRequest: [nonEmpty, "text"],
  interface: [isObject, "an object with type and spec"],
  callers: [nonEmpty, "text"],
  dataClassification: [nonEmpty, "text"],
  localRun: [nonEmpty, "text"],
  replacement: [nonEmpty, "text"],
  endDate: [isDate, "a date as YYYY-MM-DD"],
  agentNotes: [nonEmpty, "text"],
  entities: [(v) => isTextList(v), "a list of text"],
  repo: [isHttpsLink, "an absolute https URL"],
  specLink: [isHttpsLink, "an absolute https URL"],
  stale: [(v) => isObject(v) && isDate(v.lastGood), "an object with lastGood as YYYY-MM-DD"],
};

/**
 * Lists what a service is missing or has wrong, as warnings (B11, B30, B34). The id is not
 * covered: a missing or repeated id is an error, found by the check and the consult themselves.
 * @param {object} service - One registered service.
 * @param {{inSnapshot?: boolean}} [options] - True for a service in a snapshot.
 * @returns {{field: string, message: string, kind: "missing"|"shape"|"value"|"version"|"unexpected"}[]}
 */
export function serviceFindings(service, { inSnapshot = false } = {}) {
  const findings = [];
  const add = (field, kind, message) => findings.push({ field, kind, message });
  const levels = [
    ...MUST_FIELDS.filter((field) => field !== "id").map((field) => [field, "Must"]),
    ...SHOULD_FIELDS.map((field) => [field, "Should"]),
    ...(service.status === "deprecated" ? DEPRECATED_FIELDS.map((field) => [field, "Should, when deprecated"]) : []),
    ...(inSnapshot ? [["repo", "Must, in a snapshot"], ["specLink", "Must, in a snapshot"]] : []),
  ];
  const optional = [...MAY_FIELDS, ...(service.status === "deprecated" ? [] : DEPRECATED_FIELDS), ...(inSnapshot ? ["stale"] : [])];
  for (const [field, level] of levels) {
    if (!Object.hasOwn(service, field)) add(field, "missing", `is missing (${level})`);
  }
  for (const field of [...levels.map(([field]) => field), ...optional]) {
    if (!Object.hasOwn(service, field)) continue;
    const [valid, expected] = SHAPES[field];
    if (!valid(service[field])) add(field, "shape", `has the wrong shape: expected ${expected}`);
  }
  if (isObject(service.owner)) {
    for (const part of ["team", "contact"]) if (!nonEmpty(service.owner[part])) add(`owner.${part}`, "missing", "is missing (Must)");
  }
  if (isObject(service.interface)) {
    if (!nonEmpty(service.interface.type)) add("interface.type", "missing", "is missing (Must)");
    else if (!INTERFACE_TYPES.includes(service.interface.type)) {
      add("interface.type", "value", `is ${service.interface.type}, not one of ${INTERFACE_TYPES.join(", ")}`);
    }
    if (!nonEmpty(service.interface.spec)) add("interface.spec", "missing", "is missing (Must): the repo has no interface spec");
  }
  if (nonEmpty(service.status) && !SERVICE_STATUSES.includes(service.status)) {
    add("status", "value", `is ${service.status}, not one of ${SERVICE_STATUSES.join(", ")}`);
  }
  if (inSnapshot && !nonEmpty(service.interfaceVersion)) add("interfaceVersion", "version", "is not given by the spec");
  const known = [...MUST_FIELDS, ...SHOULD_FIELDS, ...DEPRECATED_FIELDS, ...MAY_FIELDS, ...(inSnapshot ? SNAPSHOT_FIELDS : [])];
  for (const field of Object.keys(service)) {
    if (!known.includes(field)) add(field, "unexpected", "is not defined by the contract");
  }
  return findings;
}

/**
 * Reads the major number of a file's contract version.
 * @returns {number|null} Null when there is no version of the form N.N.N.
 */
export function contractMajor(file) {
  const match = /^(\d+)\.\d+\.\d+$/.exec(isObject(file) && typeof file.contractVersion === "string" ? file.contractVersion : "");
  return match ? Number(match[1]) : null;
}

const VERSION = { type: "string", pattern: "^1\\.\\d+\\.\\d+$" };
const text = { type: "string", minLength: 1 };
const SCHEMA_BASE = "https://raw.githubusercontent.com/jamiemitchellconsultants/pencils-down/service-registry-contract-v1.0.0/installer/assets/service-registry-contract/1.0.0";
const services = { type: "array", items: { type: "object", required: ["id"], properties: { id: text } } };

/**
 * The JSON Schema for a contract 1.x service description (ADR 0017). It holds only the error
 * rules, so a plain validator passes and fails what the check passes and fails. Published as
 * service-description.schema.json.
 */
export const DESCRIPTION_SCHEMA = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: `${SCHEMA_BASE}/service-description.schema.json`,
  title: "Pencils Down service description, contract 1.0.0",
  type: "object",
  required: ["contractVersion", "services"],
  properties: { contractVersion: VERSION, services },
};

/** The JSON Schema for a contract 1.x registry snapshot. Published as registry-snapshot.schema.json. */
export const REGISTRY_SNAPSHOT_SCHEMA = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: `${SCHEMA_BASE}/registry-snapshot.schema.json`,
  title: "Pencils Down registry snapshot, contract 1.0.0",
  type: "object",
  required: ["contractVersion", "name", "revision", "services"],
  properties: { contractVersion: VERSION, name: text, revision: text, services },
};

export const FILE_KINDS = ["description", "snapshot"];
const TOP_FIELDS = { description: ["contractVersion", "services"], snapshot: ["contractVersion", "name", "revision", "contact", "services"] };

function toFinding({ path, message }, file) {
  const match = /^services\[(\d+)\](?:\.(.+))?$/.exec(path);
  if (!match) return { service: null, field: path, message };
  const service = file.services[Number(match[1])];
  const id = isObject(service) && nonEmpty(service.id) ? service.id : `services[${match[1]}]`;
  return { service: id, field: match[2] ?? "(service)", message };
}

/**
 * The contract check (B34, B35): the schema and repeated ids as errors, then every warning. An
 * unsupported major is reported alone.
 * @param {"description"|"snapshot"} kind - Which file this is.
 * @param {unknown} file - The parsed file.
 * @param {{bytes?: number}} [options] - The file's size, for the size warning.
 * @returns {{errors: Finding[], warnings: Finding[]}} Finding is {service: string|null, field: string, message: string}.
 */
export function checkRegistryFile(kind, file, { bytes = 0 } = {}) {
  const errors = [];
  const warnings = [];
  const major = contractMajor(file);
  if (major !== null && major !== SUPPORTED_MAJOR) {
    errors.push({ service: null, field: "contractVersion", message: `contract major ${major} is not supported; this check supports major ${SUPPORTED_MAJOR}` });
    return { errors, warnings };
  }
  const schema = kind === "snapshot" ? REGISTRY_SNAPSHOT_SCHEMA : DESCRIPTION_SCHEMA;
  for (const error of validateSchema(file, schema)) errors.push(toFinding(error, file));
  if (!isObject(file)) return { errors, warnings };
  const list = Array.isArray(file.services) ? file.services : [];
  const counts = new Map();
  for (const service of list) if (isObject(service) && nonEmpty(service.id)) counts.set(service.id, (counts.get(service.id) ?? 0) + 1);
  for (const [id, count] of counts) if (count > 1) errors.push({ service: id, field: "id", message: "is used by more than one service" });
  if (kind === "snapshot" && !Object.hasOwn(file, "contact")) warnings.push({ service: null, field: "contact", message: "is missing (Should)" });
  for (const field of Object.keys(file)) {
    if (!TOP_FIELDS[kind].includes(field)) warnings.push({ service: null, field, message: "is not defined by the contract" });
  }
  for (const service of list) {
    if (!isObject(service) || !nonEmpty(service.id)) continue;
    for (const { field, message } of serviceFindings(service, { inSnapshot: kind === "snapshot" })) warnings.push({ service: service.id, field, message });
  }
  if (kind === "snapshot" && list.length > MAX_SERVICES) {
    warnings.push({ service: null, field: "services", message: `holds ${list.length} services; a consult reads at most ${MAX_SERVICES}` });
  }
  if (kind === "snapshot" && bytes > MAX_BYTES) {
    warnings.push({ service: null, field: "(file)", message: `is ${bytes} bytes; a consult reads at most ${MAX_BYTES}` });
  }
  return { errors, warnings };
}

/**
 * Formats a check result as lines, errors first, ending with a count line.
 * @returns {string[]}
 */
export function formatRegistryCheck(kind, { errors, warnings }) {
  const line = (level, { service, field, message }) => `${level} ${service ?? kind} ${field}: ${message}`;
  return [
    ...errors.map((finding) => line("error", finding)),
    ...warnings.map((finding) => line("warning", finding)),
    `check: ${errors.length} errors, ${warnings.length} warnings`,
  ];
}

/**
 * Runs the contract check on a description or snapshot file and prints its findings (B34 to B36).
 * @param {"description"|"snapshot"} kind
 * @param {string} file - An absolute path.
 * @param {(line: string) => void} out
 * @returns {number} 0 when it passes, 2 when it has errors, 1 when the file cannot be read.
 */
export function runRegistryCheck(kind, file, out) {
  let raw;
  let parsed;
  try {
    raw = readFileSync(file);
    parsed = JSON.parse(raw.toString("utf8"));
  } catch (error) {
    const why = error.code === "ENOENT" ? "no such file" : error instanceof SyntaxError ? `it is not JSON (${error.message})` : error.message;
    out(`check: cannot read ${file}: ${why}`);
    return 1;
  }
  const result = checkRegistryFile(kind, parsed, { bytes: raw.byteLength });
  for (const line of formatRegistryCheck(kind, result)) out(line);
  return result.errors.length > 0 ? 2 : 0;
}
