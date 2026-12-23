import { KmzFolder } from '@/utils/interfaces';
import React, { useMemo, useState } from 'react';

// Some fields, like names and IDs, have thousands of values
const MAX_VALUES_SHOWN = 50;

interface ExpandableProps {
  label: string;
  meta: string;
  children: React.ReactNode;
}

// The content is only created while open, so closed rows cost nothing
function Expandable({ label, meta, children }: ExpandableProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <li>
      <button className="tree-row" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>
        <span className="tree-chevron">{isOpen ? '▾' : '▸'}</span>
        <span>{label}</span>
        <span className="tree-meta">{meta}</span>
      </button>
      {isOpen && children}
    </li>
  );
}

function ValueList({ values }: { values: Map<string, number> }) {
  const sorted = useMemo(() => [...values].sort((a, b) => b[1] - a[1]), [values]);
  const hiddenCount = sorted.length - MAX_VALUES_SHOWN;

  return (
    <ul className="tree-level">
      {sorted.slice(0, MAX_VALUES_SHOWN).map(([value, count]) => (
        <li key={value} className="value-row">
          <span className={value ? '' : 'empty-value'}>{value || '(empty)'}</span>
          <span className="tree-meta">{count.toLocaleString()}</span>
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

export function FolderList({ folders }: { folders: KmzFolder[] }) {
  return (
    <ul className="folder-list">
      {folders.map(folder => (
        <Expandable
          key={folder.name}
          label={folder.name || '(no folder)'}
          meta={`${folder.pointCount.toLocaleString()} ${folder.pointCount === 1 ? 'point' : 'points'}`}
        >
          <ul className="tree-level">
            {[...folder.fields].map(([field, values]) => (
              <Expandable key={field} label={field} meta={describeValues(values)}>
                <ValueList values={values} />
              </Expandable>
            ))}
          </ul>
        </Expandable>
      ))}
    </ul>
  );
}
