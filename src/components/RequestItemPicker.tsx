import React, { useState } from 'react';
import { Check, X } from 'lucide-react';
import { cn } from '../lib/utils';
import { getCategoryIcon } from './Tag';
import {
  CatalogDetailField,
  CatalogNode,
  CatalogQuestion,
  REQUEST_CATALOG,
} from '../data/requestCatalog';
import {
  RequestSelectionState,
  buildRequest,
  countSelectedItems,
  fieldKey,
  formatItemQuantity,
  isFinalType,
  removeItem,
  toggleNode,
} from '../lib/requestItems';

interface RequestItemPickerProps {
  value: RequestSelectionState;
  onChange: (next: RequestSelectionState) => void;
  activeCategoryId: string;
  onActiveCategoryChange: (categoryId: string) => void;
}

/**
 * Category tabs plus nested checkboxes for the supply request form. Checking
 * a subtype reveals its sub-subtypes; each final type gets a small quantity
 * box between its name and its checkbox. Picks on every tab are kept.
 */
export default function RequestItemPicker({ value, onChange, activeCategoryId, onActiveCategoryChange }: RequestItemPickerProps) {
  // Path of the final type checked most recently, so its quantity box takes focus.
  const [focusPath, setFocusPath] = useState<string | null>(null);
  const category = REQUEST_CATALOG.find(c => c.id === activeCategoryId) || REQUEST_CATALOG[0];
  const built = buildRequest(value);

  const toggle = (node: CatalogNode, path: string) => {
    const willCheck = !value.selected[path];
    onChange(toggleNode(value, path));
    setFocusPath(willCheck && isFinalType(node) && !node.noQuantity ? path : null);
  };

  const ctx: NodeContext = { value, onChange, toggle, focusPath };

  return (
    <div className="space-y-4">
      {/* 1. Category tabs */}
      <div>
        <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">1. Categories*</label>
        <p className="text-[11px] text-slate-500 mb-2">
          Switch between tabs to add items from other categories. Your selections on each tab are kept.
        </p>
        <div className="flex flex-wrap p-1 bg-slate-100 rounded-[5px] gap-1">
          {REQUEST_CATALOG.map(cat => {
            const isActive = category.id === cat.id;
            const pickedCount = countSelectedItems(value, cat);
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onActiveCategoryChange(cat.id)}
                className={cn(
                  'flex-1 min-w-[120px] py-2 px-2.5 rounded-[5px] text-xs font-bold transition-all text-center flex items-center justify-center gap-1.5 cursor-pointer',
                  isActive ? 'bg-white text-brand-primary shadow-xs' : 'text-slate-600 hover:text-slate-900'
                )}
              >
                {getCategoryIcon(cat.label, 13)}
                <span>{cat.label}</span>
                {pickedCount > 0 && (
                  <span
                    className="min-w-[18px] h-[18px] px-1 rounded-full bg-brand-primary text-white text-[10px] font-bold flex items-center justify-center"
                    title={`${pickedCount} item${pickedCount === 1 ? '' : 's'} selected`}
                  >
                    {pickedCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Items in the active category */}
      <div className="p-4 rounded-[5px] border border-slate-200 bg-slate-50 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">2. Items ({category.label})</label>
          <span className="text-[11px] text-slate-400 font-medium shrink-0">Select all that apply</span>
        </div>
        <p className="text-[11px] text-slate-500 -mt-1">
          {category.description} Checking an item opens more options; enter a quantity in the box next to each final item.
        </p>

        <Questions node={category} path={category.id} ctx={ctx} />
        {category.prompt && <p className="text-xs font-semibold text-slate-700">{category.prompt}</p>}
        <NodeList nodes={category.children} parentPath={category.id} ctx={ctx} />
        <Details node={category} path={category.id} ctx={ctx} />
      </div>

      {/* Running summary of picks across every category tab */}
      <div className="p-3 rounded-[5px] border border-dashed border-slate-300 bg-white">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">Your request so far</span>
          <span className="text-[11px] text-slate-500 font-medium">
            {built.items.length} item{built.items.length === 1 ? '' : 's'}
            {built.tree.length > 0 && ` in ${built.tree.length} categor${built.tree.length === 1 ? 'y' : 'ies'}`}
            {built.totalQuantity > 0 && ` · ${built.totalQuantity.toLocaleString()} units`}
          </span>
        </div>
        {built.tree.length === 0 ? (
          <p className="text-[11px] text-slate-400">
            No items selected yet. Pick items above; you can add from several categories before submitting.
          </p>
        ) : (
          <div className="space-y-2">
            {built.tree.map(cat => (
              <div key={cat.id}>
                <button
                  type="button"
                  onClick={() => onActiveCategoryChange(cat.id)}
                  className="text-[11px] font-bold text-slate-700 hover:text-brand-primary flex items-center gap-1 mb-1 cursor-pointer"
                >
                  {getCategoryIcon(cat.label, 12)}
                  {cat.label}
                </button>
                <ul className="space-y-1">
                  {built.items
                    .filter(item => item.categoryId === cat.id)
                    .map(item => {
                      const path = [item.categoryId, ...item.pathIds].join('/');
                      return (
                        <li
                          key={path}
                          className="flex items-center justify-between gap-2 pl-2 pr-1 py-1 rounded-[4px] bg-brand-secondary/15 text-[11px]"
                        >
                          <span className="text-brand-dark font-semibold truncate" title={item.label}>{item.label}</span>
                          <span className="flex items-center gap-1.5 shrink-0">
                            <span
                              className={cn(
                                'font-bold',
                                (item.unit === null ? !item.details.length : item.quantity === null) ? 'text-amber-600' : 'text-slate-700'
                              )}
                            >
                              {item.unit === null
                                ? item.details.length ? 'Description added' : 'Needs description'
                                : item.quantity === null ? 'Needs quantity' : formatItemQuantity(item)}
                            </span>
                            <button
                              type="button"
                              onClick={() => onChange(removeItem(value, path))}
                              className="text-slate-500 hover:text-red-600 cursor-pointer"
                              aria-label={`Remove ${item.label}`}
                            >
                              <X size={11} />
                            </button>
                          </span>
                        </li>
                      );
                    })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

interface NodeContext {
  value: RequestSelectionState;
  onChange: (next: RequestSelectionState) => void;
  toggle: (node: CatalogNode, path: string) => void;
  focusPath: string | null;
}

function NodeList({ nodes, parentPath, ctx }: { nodes: CatalogNode[]; parentPath: string; ctx: NodeContext }) {
  // Lists of plain final types (sizes, simple supplies) fit two to a row;
  // lists with nested options stay one per row so the branches have room.
  const compact = nodes.length > 3 && nodes.every(n => isFinalType(n) && !n.questions && !n.details);
  return (
    <div className={cn('grid gap-2', compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1')}>
      {nodes.map(node => (
        <React.Fragment key={node.id}>
          <NodeRow node={node} path={`${parentPath}/${node.id}`} ctx={ctx} />
        </React.Fragment>
      ))}
    </div>
  );
}

function NodeRow({ node, path, ctx }: { node: CatalogNode; path: string; ctx: NodeContext }) {
  const { value, onChange, toggle, focusPath } = ctx;
  const checked = !!value.selected[path];
  const final = isFinalType(node);
  const showQuantity = final && checked && !node.noQuantity;
  const quantity = value.quantities[path] || '';
  const hasFollowUps = checked && (!final || node.questions?.length || node.details?.length);

  return (
    <div className="space-y-2">
      <div
        onClick={() => toggle(node, path)}
        className={cn(
          'p-2.5 rounded-[5px] border text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer',
          checked ? 'bg-white border-brand-primary text-brand-primary shadow-xs' : 'bg-white/60 border-slate-200 text-slate-700 hover:bg-white'
        )}
      >
        <span className="flex-1 min-w-0">{node.label}</span>

        {showQuantity && (
          <span className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
            <input
              type="number"
              min={1}
              inputMode="numeric"
              placeholder="Qty"
              aria-label={`Quantity of ${node.label}`}
              autoFocus={focusPath === path}
              value={quantity}
              onChange={e => onChange({ ...value, quantities: { ...value.quantities, [path]: e.target.value } })}
              className={cn(
                'w-16 px-1.5 py-1 rounded-[4px] border text-xs font-bold text-slate-800 text-right focus:outline-none focus:ring-2 focus:ring-brand-primary/20',
                quantity ? 'border-slate-300' : 'border-amber-300 bg-amber-50/60'
              )}
            />
            <span className="text-[10px] font-medium text-slate-400 max-w-[64px] truncate" title={node.unit}>{node.unit || 'units'}</span>
          </span>
        )}

        <button
          type="button"
          role="checkbox"
          aria-checked={checked}
          aria-label={node.label}
          onClick={e => {
            e.stopPropagation();
            toggle(node, path);
          }}
          className={cn(
            'w-4 h-4 rounded border flex items-center justify-center text-[10px] shrink-0 cursor-pointer',
            checked ? 'bg-brand-primary border-brand-primary text-white' : 'border-slate-300 bg-white'
          )}
        >
          {checked && <Check size={11} />}
        </button>
      </div>

      {hasFollowUps && (
        <div className="ml-3 pl-3 border-l-2 border-brand-primary/25 space-y-2.5">
          <Questions node={node} path={path} ctx={ctx} />
          {!final && (
            <>
              {node.prompt && <p className="text-xs font-semibold text-slate-700 pt-0.5">{node.prompt}</p>}
              {node.hint && <p className="text-[11px] text-slate-500">{node.hint}</p>}
              <NodeList nodes={node.children!} parentPath={path} ctx={ctx} />
            </>
          )}
          <Details node={node} path={path} ctx={ctx} />
        </div>
      )}
    </div>
  );
}

function Questions({ node, path, ctx }: { node: CatalogNode; path: string; ctx: NodeContext }) {
  if (!node.questions?.length) return null;
  return (
    <>
      {node.questions.map(question => (
        <React.Fragment key={question.id}>
          <QuestionChips question={question} path={path} ctx={ctx} />
        </React.Fragment>
      ))}
    </>
  );
}

function QuestionChips({ question, path, ctx }: { question: CatalogQuestion; path: string; ctx: NodeContext }) {
  const { value, onChange } = ctx;
  const key = fieldKey(path, question.id);
  const picked = value.answers[key] || [];
  const pick = (option: string) => {
    const next = question.multi
      ? picked.includes(option) ? picked.filter(o => o !== option) : [...picked, option]
      : picked.includes(option) ? [] : [option];
    onChange({ ...value, answers: { ...value.answers, [key]: next } });
  };
  return (
    <div>
      <p className="text-[11px] font-semibold text-slate-600 mb-1.5">
        {question.label}
        <span className="font-normal text-slate-400"> {question.multi ? '(select all that apply)' : '(pick one)'}</span>
      </p>
      <div className="flex flex-wrap gap-1.5">
        {question.options.map(option => {
          const on = picked.includes(option);
          return (
            <button
              key={option}
              type="button"
              aria-pressed={on}
              onClick={() => pick(option)}
              className={cn(
                'px-2.5 py-1 rounded-full border text-[11px] font-semibold text-left transition-all cursor-pointer',
                on ? 'bg-brand-primary text-white border-brand-primary' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
              )}
            >
              {option}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Details({ node, path, ctx }: { node: CatalogNode; path: string; ctx: NodeContext }) {
  if (!node.details?.length) return null;
  return (
    <>
      {node.details.map(field => (
        <React.Fragment key={field.id}>
          <DetailInput field={field} path={path} ctx={ctx} />
        </React.Fragment>
      ))}
    </>
  );
}

function DetailInput({ field, path, ctx }: { field: CatalogDetailField; path: string; ctx: NodeContext }) {
  const { value, onChange } = ctx;
  const key = fieldKey(path, field.id);
  const text = value.details[key] || '';
  return (
    <div>
      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
        {field.label}
        {field.required && <span className="text-red-500"> *</span>}
      </label>
      <textarea
        rows={2}
        value={text}
        placeholder={field.placeholder}
        onChange={e => onChange({ ...value, details: { ...value.details, [key]: e.target.value } })}
        className={cn(
          'w-full px-3 py-2 rounded-[5px] border text-xs leading-relaxed bg-white focus:outline-none focus:ring-2 focus:ring-brand-primary/20',
          field.required && !text.trim() ? 'border-amber-300' : 'border-slate-200'
        )}
      />
    </div>
  );
}
