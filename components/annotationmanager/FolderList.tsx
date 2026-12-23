import SearchInput from '@/components/ui/SearchInput';
import { FolderMatch, searchFolders } from '@/utils/annotationRules';
import { KmzFolder } from '@/utils/interfaces';
import { MIN_SEARCH_LENGTH, toSearch } from '@/utils/search';
import React, { useDeferredValue, useMemo, useState } from 'react';

// Some fields, like names and IDs, have thousands of values
const MAX_VALUES_SHOWN = 50;
// Fewer in a search, which opens many fields at once
const MAX_VALUES_FOUND = 20;

interface ExpandableProps {
  label: React.ReactNode;
  meta: string;
  // Shown at the end of the row, for example a button
  action?: React.ReactNode;
  isInitiallyOpen?: boolean;
  children: React.ReactNode;
}

// The content is only created while open, so closed rows cost nothing
export function Expandable({ label, meta, action, isInitiallyOpen = false, children }: ExpandableProps) {
  const [isOpen, setIsOpen] = useState(isInitiallyOpen);

  return (
    <li>
      <div className="tree-line">
        <button className="tree-row" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>
          <span className="tree-chevron">{isOpen ? '▾' : '▸'}</span>
          <span>{label}</span>
          <span className="tree-meta">{meta}</span>
        </button>
        {action}
      </div>
      {isOpen && children}
    </li>
  );
}

interface AddRuleButtonProps {
  title: string;
  // Undefined while a rule can't be added
  onClick?: () => void;
}

function AddRuleButton({ title, onClick }: AddRuleButtonProps) {
  return (
    <button
      className="icon-button"
      title={onClick ? title : 'Save or cancel the rule you are editing first'}
      disabled={!onClick}
      onClick={onClick}
    >
      + Rule
    </button>
  );
}

interface ValueListProps {
  values: Map<string, number>;
  maxShown: number;
  // Undefined while a rule can't be added
  onAddRule?: (value: string) => void;
}

function ValueList({ values, maxShown, onAddRule }: ValueListProps) {
  const sorted = useMemo(() => [...values].sort((a, b) => b[1] - a[1]), [values]);
  const hiddenCount = sorted.length - maxShown;

  return (
    <ul className="tree-level">
      {sorted.slice(0, maxShown).map(([value, count]) => (
        <li key={value} className="value-row">
          <span className={value ? '' : 'empty-value'}>{value || '(empty)'}</span>
          <span className="tree-meta">{count.toLocaleString()}</span>
          <AddRuleButton title="Start a rule from this value" onClick={onAddRule && (() => onAddRule(value))} />
        </li>
      ))}
      {hiddenCount > 0 && (
        <li className="value-row empty-value">and {hiddenCount.toLocaleString()} more</li>
      )}
    </ul>
  );
}

function describeValues(values: Map<string, number>): string {
  const count = values.size - (values.has('') ? 1 : 0);
  if (count === 0) return 'always empty';
  return `${count.toLocaleString()} ${count === 1 ? 'value' : 'values'}`;
}

interface FolderListProps {
  folders: KmzFolder[];
  // Both undefined while a rule can't be added
  onAddFolderRule?: (folder: string) => void;
  onAddRule?: (folder: string, field: string, value: string) => void;
}

/** What the file contains: folders, their fields and their values. A search opens what it finds. */
export function FolderList({ folders, onAddFolderRule, onAddRule }: FolderListProps) {
  const [query, setQuery] = useState('');
  // The list follows a moment later, so typing stays fast
  const search = useDeferredValue(toSearch(query));

  const shown = useMemo<FolderMatch[]>(
    () => (search ? searchFolders(folders, search) : folders.map(folder => ({ folder, isNameOnly: false }))),
    [folders, search]
  );

  return (
    <>
      <div className="folder-search">
        <SearchInput
          onSearch={setQuery}
          placeholder={`Search folders, fields and values, ${MIN_SEARCH_LENGTH} letters or more`}
          width="100%"
        />
      </div>

      {shown.length === 0 && <p className="rule-hint">Nothing found.</p>}

      {/* Created again for each search, so everything it finds starts open */}
      <ul className="folder-list" key={search}>
        {shown.map(({ folder, isNameOnly }) => (
          <Expandable
            key={folder.name}
            label={folder.name || '(no folder)'}
            meta={`${folder.pointCount.toLocaleString()} ${folder.pointCount === 1 ? 'point' : 'points'}`}
            isInitiallyOpen={search !== ''}
            action={
              <AddRuleButton
                title="Start a rule for the whole folder"
                onClick={onAddFolderRule && (() => onAddFolderRule(folder.name))}
              />
            }
          >
            <ul className="tree-level">
              {[...folder.fields].map(([field, values]) => (
                <Expandable
                  key={field}
                  label={field}
                  meta={describeValues(values)}
                  isInitiallyOpen={search !== '' && !isNameOnly}
                >
                  <ValueList
                    values={values}
                    maxShown={search ? MAX_VALUES_FOUND : MAX_VALUES_SHOWN}
                    onAddRule={onAddRule && (value => onAddRule(folder.name, field, value))}
                  />
                </Expandable>
              ))}
            </ul>
          </Expandable>
        ))}
      </ul>
    </>
  );
}
