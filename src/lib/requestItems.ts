// Turns what a user picked in the supply request form (src/Search.tsx) into
// the structures stored on a request document: a nested `requestTree`
// mirroring the category → subtype → sub-subtype choices, and a flat
// `requestItems` list of every final type with its quantity.
//
// Selection state is keyed by node path: catalog ids joined with "/", e.g.
// "school-supplies/notebooks/wide-ruled/spiral". A category's own path is
// just its id.

import { CatalogCategory, CatalogNode, REQUEST_CATALOG } from '../data/requestCatalog';
import { RequestAnswer, RequestDetail, RequestLineItem, RequestTreeNode } from '../types';

export interface RequestSelectionState {
  /** Checked nodes, by path. Categories are never stored here. */
  selected: Record<string, true>;
  /** Raw quantity input per final-type path. */
  quantities: Record<string, string>;
  /** Ticked options per question, keyed `${path}#${questionId}`. */
  answers: Record<string, string[]>;
  /** Free text per detail field, keyed `${path}#${fieldId}`. */
  details: Record<string, string>;
}

export const EMPTY_SELECTION: RequestSelectionState = { selected: {}, quantities: {}, answers: {}, details: {} };

export const fieldKey = (path: string, fieldId: string) => `${path}#${fieldId}`;

export const isFinalType = (node: CatalogNode) => !node.children || node.children.length === 0;

const isUnder = (key: string, path: string) => key === path || key.startsWith(`${path}/`) || key.startsWith(`${path}#`);

const dropUnder = <T,>(record: Record<string, T>, path: string): Record<string, T> =>
  Object.fromEntries(Object.entries(record).filter(([key]) => !isUnder(key, path)));

/**
 * Checks or unchecks a node. Unchecking also clears everything nested under
 * it (child picks, quantities and answers), the way the Tally form hides a
 * whole branch when its checkbox is cleared.
 */
export function toggleNode(state: RequestSelectionState, path: string): RequestSelectionState {
  if (state.selected[path]) {
    return {
      selected: dropUnder(state.selected, path),
      quantities: dropUnder(state.quantities, path),
      answers: dropUnder(state.answers, path),
      details: dropUnder(state.details, path),
    };
  }
  return { ...state, selected: { ...state.selected, [path]: true } };
}

/** Removes a final type and any parents left with no checked children. */
export function removeItem(state: RequestSelectionState, path: string): RequestSelectionState {
  let next = state.selected[path] ? toggleNode(state, path) : state;
  const parts = path.split('/');
  for (let depth = parts.length - 1; depth >= 2; depth--) {
    const parent = parts.slice(0, depth).join('/');
    const hasChild = Object.keys(next.selected).some(key => key.startsWith(`${parent}/`));
    if (next.selected[parent] && !hasChild) next = toggleNode(next, parent);
  }
  return next;
}

export function parseQuantity(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
}

interface WalkEntry {
  category: CatalogCategory;
  node: CatalogNode;
  path: string;
  ids: string[];
  labels: string[];
}

/** Every checked final type in a category, in catalog order. */
export function selectedFinalTypes(state: RequestSelectionState, category: CatalogCategory): WalkEntry[] {
  const out: WalkEntry[] = [];
  const walk = (nodes: CatalogNode[], parentPath: string, ids: string[], labels: string[]) => {
    for (const node of nodes) {
      const path = `${parentPath}/${node.id}`;
      if (!state.selected[path]) continue;
      const nextIds = [...ids, node.id];
      const nextLabels = [...labels, node.label];
      if (isFinalType(node)) out.push({ category, node, path, ids: nextIds, labels: nextLabels });
      else walk(node.children!, path, nextIds, nextLabels);
    }
  };
  walk(category.children, category.id, [], []);
  return out;
}

export const countSelectedItems = (state: RequestSelectionState, category: CatalogCategory) =>
  selectedFinalTypes(state, category).length;

function collectAnswers(state: RequestSelectionState, node: CatalogNode, path: string): RequestAnswer[] {
  return (node.questions || [])
    .map(q => ({ questionId: q.id, question: q.label, values: state.answers[fieldKey(path, q.id)] || [] }))
    .filter(a => a.values.length > 0);
}

function collectDetails(state: RequestSelectionState, node: CatalogNode, path: string): RequestDetail[] {
  return (node.details || [])
    .map(f => ({ fieldId: f.id, label: f.label, value: (state.details[fieldKey(path, f.id)] || '').trim() }))
    .filter(d => d.value.length > 0);
}

/**
 * Returns the first problem with the selection, or null if it can be sent:
 * at least one item, every checked subtype narrowed down to a final type,
 * every final type with a quantity, and required descriptions filled in.
 */
export function validateSelection(state: RequestSelectionState): string | null {
  let itemCount = 0;
  for (const category of REQUEST_CATALOG) {
    const check = (nodes: CatalogNode[], parentPath: string, labels: string[]): string | null => {
      for (const node of nodes) {
        const path = `${parentPath}/${node.id}`;
        if (!state.selected[path]) continue;
        const where = [category.label, ...labels, node.label].join(' › ');
        if (isFinalType(node)) {
          itemCount++;
          if (!node.noQuantity && parseQuantity(state.quantities[path]) === null) {
            return `Enter a quantity for ${where}.`;
          }
        } else {
          const anyChild = node.children!.some(child => state.selected[`${path}/${child.id}`]);
          if (!anyChild) return `Choose at least one option under ${where}.`;
          const problem = check(node.children!, path, [...labels, node.label]);
          if (problem) return problem;
        }
        for (const field of node.details || []) {
          if (field.required && !(state.details[fieldKey(path, field.id)] || '').trim()) {
            return `Fill in the description for ${where}.`;
          }
        }
      }
      return null;
    };
    const problem = check(category.children, category.id, []);
    if (problem) return problem;
  }
  return itemCount === 0 ? 'Select at least one item. You can pick items from as many categories as you need.' : null;
}

export interface BuiltRequest {
  /** Nested picks, one root per category with at least one item. */
  tree: RequestTreeNode[];
  /** Every final type, flattened. */
  items: RequestLineItem[];
  categoryIds: string[];
  categoryLabels: string[];
  /** Sum of all quantities (description-only entries count as 0). */
  totalQuantity: number;
  /** One-line summary for request cards, e.g. "Backpacks (3 items); Food (2 items)". */
  summary: string;
}

/** Builds the Firestore structures from a selection (validate it first). */
export function buildRequest(state: RequestSelectionState): BuiltRequest {
  const tree: RequestTreeNode[] = [];
  const items: RequestLineItem[] = [];

  for (const category of REQUEST_CATALOG) {
    const buildChildren = (nodes: CatalogNode[], parentPath: string, ids: string[], labels: string[]): RequestTreeNode[] =>
      nodes
        .filter(node => state.selected[`${parentPath}/${node.id}`])
        .map(node => {
          const path = `${parentPath}/${node.id}`;
          const pathIds = [...ids, node.id];
          const pathLabels = [...labels, node.label];
          const answers = collectAnswers(state, node, path);
          const details = collectDetails(state, node, path);
          if (isFinalType(node)) {
            const quantity = node.noQuantity ? null : parseQuantity(state.quantities[path]);
            const unit = node.noQuantity ? null : node.unit || 'units';
            items.push({
              categoryId: category.id,
              categoryLabel: category.label,
              pathIds,
              pathLabels,
              label: pathLabels.join(' › '),
              quantity,
              unit,
              answers,
              details,
            });
            return { id: node.id, label: node.label, quantity, unit, answers, details, children: [] };
          }
          return {
            id: node.id,
            label: node.label,
            quantity: null,
            unit: null,
            answers,
            details,
            children: buildChildren(node.children!, path, pathIds, pathLabels),
          };
        });

    const children = buildChildren(category.children, category.id, [], []);
    if (children.length === 0) continue;
    tree.push({
      id: category.id,
      label: category.label,
      quantity: null,
      unit: null,
      answers: collectAnswers(state, category, category.id),
      details: collectDetails(state, category, category.id),
      children,
    });
  }

  const totalQuantity = items.reduce((sum, item) => sum + (item.quantity || 0), 0);
  const summary = tree
    .map(cat => {
      const count = items.filter(item => item.categoryId === cat.id).length;
      return `${cat.label} (${count} item${count === 1 ? '' : 's'})`;
    })
    .join('; ');

  return {
    tree,
    items,
    categoryIds: tree.map(cat => cat.id),
    categoryLabels: tree.map(cat => cat.label),
    totalQuantity,
    summary,
  };
}

/** "120 notebooks" / "Description only" for a line item. */
export const formatItemQuantity = (item: Pick<RequestLineItem, 'quantity' | 'unit'>) =>
  item.quantity === null ? 'Description only' : `${item.quantity.toLocaleString()} ${item.unit || 'units'}`;
