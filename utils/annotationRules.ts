import { AnnotationRule, AnnotationRuleSet, KmzFolder, KmzPoint, RuleCondition } from '@/utils/interfaces';
import { matchesSearch } from '@/utils/search';

// Rules decide which points of the oil field KMZ are kept, and in which group.
// Their order is their priority: the first rule that matches a point gets it.

export const EMPTY_RULE_SET: AnnotationRuleSet = { version: 1, polygonPrefix: '', rules: [] };

// --- MATCHING ---

function matchesRule(point: KmzPoint, rule: AnnotationRule): boolean {
  if (!rule.enabled) return false;
  if (rule.folders.length > 0 && !rule.folders.includes(point.folder)) return false;
  return rule.conditions.every(({ field, values }) => values.includes(point.fields[field]));
}

// Cut, not rounded. Cutting the text instead of multiplying avoids results like
// 1.15 * 100 = 114.99999999999999
function cutTo5Decimals(coordinate: number): string {
  return coordinate.toFixed(10).slice(0, -5);
}

/**
 * Groups the copies of each point: same name and same location to 5 decimals.
 * The file repeats whole folders, so most wells are in it twice.
 */
export function groupCopies(points: KmzPoint[]): KmzPoint[][] {
  const groups = new Map<string, KmzPoint[]>();

  for (const point of points) {
    const key = `${cutTo5Decimals(point.latitude)},${cutTo5Decimals(point.longitude)},${point.name}`;
    const group = groups.get(key);
    if (group) group.push(point);
    else groups.set(key, [point]);
  }
  return [...groups.values()];
}

export interface RuleMatch {
  // The first copy that matches the rule
  point: KmzPoint;
  // The other copies of the same point, which are removed
  copies: KmzPoint[];
}

export interface RuleResult {
  // One per group of copies
  matches: RuleMatch[];
  // Points that also match this rule but went to one above it
  takenCount: number;
}

export interface RuleEvaluation {
  // Same order as the rules
  results: RuleResult[];
  // Points that match no rule, without counting copies
  leftOutCount: number;
}

/** Gives each group of copies to the first rule that matches any of them. */
export function evaluateRules(groups: KmzPoint[][], rules: AnnotationRule[]): RuleEvaluation {
  const results: RuleResult[] = rules.map(() => ({ matches: [], takenCount: 0 }));
  let leftOutCount = 0;

  for (const group of groups) {
    let isTaken = false;

    rules.forEach((rule, index) => {
      const point = group.find(copy => matchesRule(copy, rule));
      if (!point) return;

      if (isTaken) results[index].takenCount++;
      else results[index].matches.push({ point, copies: group.filter(copy => copy !== point) });
      isTaken = true;
    });

    if (!isTaken) leftOutCount++;
  }
  return { results, leftOutCount };
}

export interface SelectedMatch {
  match: RuleMatch;
  ruleIndex: number;
}

/** Where a point ended up, or null if no rule keeps it. Finds it by any of its copies. */
export function findMatch({ results }: RuleEvaluation, point: KmzPoint): SelectedMatch | null {
  for (const [ruleIndex, { matches }] of results.entries()) {
    const match = matches.find(item => item.point === point || item.copies.includes(point));
    if (match) return { match, ruleIndex };
  }
  return null;
}

// --- WHAT THE LOADED FILE CONTAINS ---

/** Fields of the given folders, or of all of them if none is given, with their values. */
export function collectFields(folders: KmzFolder[], names: string[]): Map<string, Map<string, number>> {
  const fields = new Map<string, Map<string, number>>();

  for (const folder of folders) {
    if (names.length > 0 && !names.includes(folder.name)) continue;

    for (const [field, values] of folder.fields) {
      const merged = fields.get(field) ?? new Map<string, number>();
      for (const [value, count] of values) merged.set(value, (merged.get(value) ?? 0) + count);
      fields.set(field, merged);
    }
  }
  return fields;
}

export interface FolderMatch {
  // With only the fields and values that match
  folder: KmzFolder;
  // True if only its name matches, so it has all its fields
  isNameOnly: boolean;
}

/**
 * Searches the names of folders and fields, and the values. A field found only
 * by its name keeps all its values.
 */
export function searchFolders(folders: KmzFolder[], search: string): FolderMatch[] {
  const found: FolderMatch[] = [];

  for (const folder of folders) {
    const fields: KmzFolder['fields'] = new Map();
    for (const [field, values] of folder.fields) {
      const matches = new Map([...values].filter(([value]) => matchesSearch(value, search)));
      if (matches.size > 0) fields.set(field, matches);
      else if (matchesSearch(field, search)) fields.set(field, values);
    }

    if (fields.size > 0) found.push({ folder: { ...folder, fields }, isNameOnly: false });
    else if (matchesSearch(folder.name, search)) found.push({ folder, isNameOnly: true });
  }
  return found;
}

export interface MissingParts {
  folders: string[];
  fields: string[];
  values: { field: string; value: string }[];
}

/** Parts of a rule that the loaded file doesn't have, or null if it has them all. */
export function findMissingParts(rule: AnnotationRule, folders: KmzFolder[]): MissingParts | null {
  const missing: MissingParts = {
    folders: rule.folders.filter(name => !folders.some(folder => folder.name === name)),
    fields: [],
    values: [],
  };

  // With none of its folders in the file, there is nowhere to look for the fields
  if (rule.folders.length === 0 || missing.folders.length < rule.folders.length) {
    const fields = collectFields(folders, rule.folders);
    for (const { field, values } of rule.conditions) {
      const known = fields.get(field);
      if (!known) missing.fields.push(field);
      else missing.values.push(...values.filter(value => !known.has(value)).map(value => ({ field, value })));
    }
  }

  const isComplete = missing.folders.length + missing.fields.length + missing.values.length === 0;
  return isComplete ? null : missing;
}

// --- CHECKING ---

/** What is wrong with a rule, written for the user, or null if it can be used. */
export function findRuleProblem(rule: AnnotationRule, otherNames: string[]): string | null {
  const name = rule.name.trim().toLowerCase();

  if (!name) return 'The rule needs a name.';
  // Each rule becomes a folder with its name in the exported KML
  if (otherNames.some(other => other.trim().toLowerCase() === name)) {
    return `There is already a rule called "${rule.name.trim()}".`;
  }
  if (rule.folders.length === 0 && rule.conditions.length === 0) {
    return 'The rule needs at least one folder or condition, or it would match every point.';
  }
  if (rule.conditions.some(condition => !condition.field)) return 'A condition has no field.';

  const withoutValues = rule.conditions.find(condition => condition.values.length === 0);
  if (withoutValues) return `The condition on "${withoutValues.field}" has no values.`;

  return null;
}

/** Rules that can't be used. Each problem is written for the user. */
export class RuleSetError extends Error {
  constructor(readonly problems: string[]) {
    super(problems.join(' '));
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// The KMZ reader trims every text, so the ones in a rule must be trimmed too
function parseTextList(value: unknown): string[] | null {
  if (!Array.isArray(value) || !value.every(item => typeof item === 'string')) return null;
  return [...new Set(value.map((item: string) => item.trim()))];
}

function parseCondition(input: unknown, label: string, problems: string[]): RuleCondition | null {
  if (!isObject(input)) {
    problems.push(`${label} is not an object.`);
    return null;
  }
  const values = parseTextList(input.values);

  if (typeof input.field !== 'string') problems.push(`${label}: "field" must be a text.`);
  else if (input.op !== 'in') problems.push(`${label}: "op" must be "in", the only one supported.`);
  else if (!values) problems.push(`${label}: "values" must be a list of texts.`);
  else return { field: input.field.trim(), op: 'in', values };

  return null;
}

function parseRule(input: unknown, position: number, problems: string[]): AnnotationRule | null {
  if (!isObject(input)) {
    problems.push(`Rule ${position} is not an object.`);
    return null;
  }
  if (typeof input.name !== 'string') {
    problems.push(`Rule ${position}: "name" must be a text.`);
    return null;
  }

  const name = input.name.trim();
  const label = `Rule ${position} ("${name}")`;
  const problemsBefore = problems.length;
  // Rules saved before this setting existed don't have it
  const { color, enabled = true } = input;
  const folders = parseTextList(input.folders);

  const isColor = typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color);
  if (!isColor) problems.push(`${label}: "color" must look like "#2D8CF0".`);
  if (typeof enabled !== 'boolean') problems.push(`${label}: "enabled" must be true or false.`);
  if (!folders) problems.push(`${label}: "folders" must be a list of texts.`);
  if (!Array.isArray(input.conditions)) {
    problems.push(`${label}: "conditions" must be a list.`);
    return null;
  }

  const conditions = input.conditions.map((condition, index) =>
    parseCondition(condition, `${label}, condition ${index + 1}`, problems)
  );
  if (problems.length > problemsBefore) return null;

  return {
    name,
    color: color as string,
    enabled: enabled as boolean,
    folders: folders as string[],
    conditions: conditions as RuleCondition[],
  };
}

/** Checks rules that come from a file or from storage. Throws a RuleSetError. */
export function parseRuleSet(input: unknown): AnnotationRuleSet {
  if (!isObject(input) || !('version' in input) || !Array.isArray(input.rules)) {
    throw new RuleSetError(['It has no "version" and list of "rules", so it is not a rules file.']);
  }
  if (input.version !== 1) {
    throw new RuleSetError([`The version is ${JSON.stringify(input.version)}, and only version 1 is supported.`]);
  }

  const problems: string[] = [];
  const { polygonPrefix = '' } = input;
  if (typeof polygonPrefix !== 'string') problems.push('"polygonPrefix" must be a text.');

  const rules: AnnotationRule[] = [];
  input.rules.forEach((item, index) => {
    const rule = parseRule(item, index + 1, problems);
    if (!rule) return;

    const problem = findRuleProblem(rule, rules.map(other => other.name));
    if (problem) problems.push(`Rule ${index + 1} ("${rule.name}"): ${problem}`);
    rules.push(rule);
  });

  if (problems.length > 0) throw new RuleSetError(problems);
  return { version: 1, polygonPrefix: polygonPrefix as string, rules };
}
