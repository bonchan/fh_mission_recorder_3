import SearchInput from '@/components/ui/SearchInput';
import { useMemo, useState } from 'react';

const MAX_OPTIONS_SHOWN = 100;
const MIN_OPTIONS_FOR_SEARCH = 10;

interface OptionPickerProps {
  // Null when no file is loaded: only what is already selected can be shown
  options: string[] | null;
  selected: string[];
  onChange: (selected: string[]) => void;
  searchPlaceholder: string;
}

// Lets "bateria" find "Batería"
function simplify(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** A searchable checklist. Selected options that the file doesn't have stay in it, marked. */
export function OptionPicker({ options, selected, onChange, searchPlaceholder }: OptionPickerProps) {
  const [query, setQuery] = useState('');

  // What was selected on opening goes first. It isn't updated while the list is
  // open, so rows don't move when they are clicked.
  const [pinned] = useState(selected);

  const rows = useMemo(() => {
    const known = new Set(options ?? []);
    const missing = selected.filter(value => !known.has(value));
    return [...new Set([...pinned, ...missing, ...known])]
      .map(value => ({ value, isMissing: options !== null && !known.has(value) }));
  }, [options, pinned, selected]);

  const matches = query ? rows.filter(row => simplify(row.value).includes(simplify(query))) : rows;
  const hiddenCount = matches.length - MAX_OPTIONS_SHOWN;

  const toggle = (value: string) => {
    onChange(selected.includes(value) ? selected.filter(item => item !== value) : [...selected, value]);
  };

  return (
    <div className="option-picker">
      {rows.length >= MIN_OPTIONS_FOR_SEARCH && (
        <SearchInput onSearch={setQuery} placeholder={searchPlaceholder} width="100%" />
      )}
      <ul>
        {matches.slice(0, MAX_OPTIONS_SHOWN).map(({ value, isMissing }) => (
          <li key={value}>
            <label>
              <input type="checkbox" checked={selected.includes(value)} onChange={() => toggle(value)} />
              <span className={value ? '' : 'empty-value'}>{value || '(empty)'}</span>
              {isMissing && <span className="missing-note">not in this file</span>}
            </label>
          </li>
        ))}
        {hiddenCount > 0 && (
          <li className="empty-value">{hiddenCount.toLocaleString()} more: search to find them</li>
        )}
        {matches.length === 0 && <li className="empty-value">{query ? 'Nothing found' : 'Nothing to pick'}</li>}
      </ul>
    </div>
  );
}
