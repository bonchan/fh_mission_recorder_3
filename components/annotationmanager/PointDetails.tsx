import { SelectedMatch } from '@/utils/annotationRules';
import { AnnotationRule, KmzPoint } from '@/utils/interfaces';

const showName = (point: KmzPoint) => point.name || '(no name)';
const showFolder = (point: KmzPoint) => point.folder || '(no folder)';

interface PointDetailsProps {
  selected: SelectedMatch;
  rules: AnnotationRule[];
}

/** Everything the file says about the selected point. */
export function PointDetails({ selected, rules }: PointDetailsProps) {
  const { point, copies } = selected.match;
  const rule = rules[selected.ruleIndex];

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
