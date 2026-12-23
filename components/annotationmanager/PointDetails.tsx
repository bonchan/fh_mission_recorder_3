import { findClosest, RuleEvaluation, SelectedMatch } from '@/utils/annotationRules';
import { AnnotationRule, KmzPoint } from '@/utils/interfaces';
import { useMemo } from 'react';

const CLOSEST_COUNT = 5;

const showName = (point: KmzPoint) => point.name || '(no name)';
const showFolder = (point: KmzPoint) => point.folder || '(no folder)';

function showDistance(meters: number): string {
  return meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(1)} km`;
}

interface PointDetailsProps {
  selected: SelectedMatch;
  rules: AnnotationRule[];
  evaluation: RuleEvaluation;
  onSelect: (point: KmzPoint) => void;
}

/** Everything the file says about the selected point, and the points around it. */
export function PointDetails({ selected, rules, evaluation, onSelect }: PointDetailsProps) {
  const { point, copies } = selected.match;
  const rule = rules[selected.ruleIndex];

  const closest = useMemo(() => findClosest(evaluation, point, CLOSEST_COUNT), [evaluation, point]);

  const fields = Object.entries(point.fields);
  const filledFields = fields.filter(([, value]) => value !== '');
  const emptyCount = fields.length - filledFields.length;

  return (
    <>
      <div className="panel-header">
        <h2>{showName(point)}</h2>
      </div>

      <div className="point-details">
        <dl className="rule-details">
          <dt>Folder</dt>
          <dd>
            {showFolder(point)}
            {copies.length > 0 && <div className="result-note">also in {copies.map(showFolder).join(', ')}</div>}
          </dd>
          <dt>Rule</dt>
          <dd>
            <span className="rule-swatch result-swatch" style={{ backgroundColor: rule.color }} />
            {rule.name}
          </dd>
        </dl>

        <h3>Closest points</h3>
        <ul className="result-groups">
          {closest.map(({ match, ruleIndex, distance }, index) => (
            <li key={`${index}/${match.point.name}`}>
              <button className="result-row closest-row" title="Select it" onClick={() => onSelect(match.point)}>
                <span className="rule-swatch" title={rules[ruleIndex].name} style={{ backgroundColor: rules[ruleIndex].color }} />
                {showName(match.point)}
                <span className="tree-meta">{showDistance(distance)}</span>
              </button>
            </li>
          ))}
          {closest.length === 0 && <li className="empty-value">There are no other points here</li>}
        </ul>

        <h3>Information in the file</h3>
        {filledFields.length > 0 && (
          <table className="field-table">
            <tbody>
              {filledFields.map(([field, value]) => (
                <tr key={field}>
                  <th scope="row">{field}</th>
                  <td>{value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {filledFields.length === 0 && <p className="empty-value">None</p>}
        {emptyCount > 0 && <p className="empty-value">Empty fields not shown: {emptyCount}</p>}
      </div>
    </>
  );
}
