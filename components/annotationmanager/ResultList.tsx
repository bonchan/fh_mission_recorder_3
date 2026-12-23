import { Expandable } from '@/components/annotationmanager/FolderList';
import Button from '@/components/ui/Button';
import { RuleEvaluation, RuleMatch } from '@/utils/annotationRules';
import { AnnotationRule, KmzPoint } from '@/utils/interfaces';
import { useMemo } from 'react';

const MAX_ROWS_SHOWN = 1000;

const collator = new Intl.Collator(undefined, { numeric: true });
const sortByName = (matches: RuleMatch[]) =>
  [...matches].sort((a, b) => collator.compare(a.point.name, b.point.name));

const countPoints = (count: number) => `${count.toLocaleString()} ${count === 1 ? 'point' : 'points'}`;
const showFolder = (point: KmzPoint) => point.folder || '(no folder)';

function describeLeftOut(keptCount: number, leftOutCount: number): string {
  if (keptCount + leftOutCount === 0) return 'The file has no points inside this polygon.';
  if (leftOutCount === 0) return 'Every point inside the polygon matches a rule.';
  return `Left out inside the polygon, because no rule matches: ${countPoints(leftOutCount)}.`;
}

interface ResultListProps {
  polygonName: string;
  rules: AnnotationRule[];
  evaluation: RuleEvaluation;
  onFocus: (point: KmzPoint) => void;
  onExport: () => void;
}

/** The points kept inside the polygon, grouped by rule, and the copies that were removed. */
export function ResultList({ polygonName, rules, evaluation, onFocus, onExport }: ResultListProps) {
  const { results, leftOutCount } = evaluation;
  const keptCount = results.reduce((total, { matches }) => total + matches.length, 0);

  const withCopies = useMemo(
    () => results.flatMap(({ matches }) => matches.filter(({ copies }) => copies.length > 0)),
    [results]
  );
  const copyCount = withCopies.reduce((total, { copies }) => total + copies.length, 0);

  return (
    <>
      <div className="panel-header">
        <h2>{countPoints(keptCount)} in {polygonName}</h2>
        <Button width="auto" disabled={keptCount === 0} onClick={onExport}>Export KML</Button>
      </div>

      <div className="result-list">
        <p className="rule-hint">
          {describeLeftOut(keptCount, leftOutCount)}
        </p>

        <ul className="result-groups">
          {rules.map((rule, index) => (
            <Expandable
              key={rule.name}
              label={
                <>
                  <span className="rule-swatch result-swatch" style={{ backgroundColor: rule.color }} />
                  {rule.name}
                </>
              }
              meta={countPoints(results[index].matches.length)}
            >
              <MatchRows matches={results[index].matches} onFocus={onFocus} />
            </Expandable>
          ))}
        </ul>

        <ul className="result-groups result-duplicates">
          <Expandable label="Removed duplicates" meta={copyCount.toLocaleString()}>
            <MatchRows
              matches={withCopies}
              onFocus={onFocus}
              describe={({ point, copies }) =>
                `kept from ${showFolder(point)}, removed from ${copies.map(showFolder).join(', ')}`}
            />
          </Expandable>
        </ul>
      </div>
    </>
  );
}

interface MatchRowsProps {
  matches: RuleMatch[];
  onFocus: (point: KmzPoint) => void;
  describe?: (match: RuleMatch) => string;
}

function MatchRows({ matches, onFocus, describe }: MatchRowsProps) {
  const sorted = useMemo(() => sortByName(matches), [matches]);
  const hiddenCount = sorted.length - MAX_ROWS_SHOWN;

  return (
    <ul className="tree-level">
      {sorted.slice(0, MAX_ROWS_SHOWN).map((match, index) => (
        // Names can repeat in different places
        <li key={`${index}/${match.point.name}`}>
          <button className="result-row" title="Show on the map" onClick={() => onFocus(match.point)}>
            {match.point.name || '(no name)'}
            {describe && <span className="result-note">{describe(match)}</span>}
          </button>
        </li>
      ))}
      {sorted.length === 0 && <li className="empty-value">None</li>}
      {hiddenCount > 0 && <li className="empty-value">and {hiddenCount.toLocaleString()} more</li>}
    </ul>
  );
}
