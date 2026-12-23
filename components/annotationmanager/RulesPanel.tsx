import { RuleEditor } from '@/components/annotationmanager/RuleEditor';
import { RuleTransfer } from '@/components/annotationmanager/RuleTransfer';
import Button from '@/components/ui/Button';
import { UnreadableRules } from '@/hooks/useAnnotationRules';
import { evaluateRules, findMissingParts, MissingParts, RuleResult } from '@/utils/annotationRules';
import { AnnotationRule, AnnotationRuleSet, KmzData, KmzPoint } from '@/utils/interfaces';
import React, { useMemo } from 'react';

export interface RuleDraft {
  rule: AnnotationRule;
  // Null for a new rule
  originalName: string | null;
}

interface RulesPanelProps {
  kmzData: KmzData | null;
  // The points of the file, grouped by copies
  groups: KmzPoint[][] | null;
  ruleSet: AnnotationRuleSet | null;
  unreadable: UnreadableRules | null;
  isSaveFailing: boolean;
  onChange: (ruleSet: AnnotationRuleSet) => void;
  draft: RuleDraft | null;
  onDraftChange: (draft: RuleDraft | null) => void;
  onAddRule: () => void;
}

const MAX_VALUES_SHOWN = 8;

const showValue = (value: string) => value || '(empty)';

function listValues(values: string[]): string {
  const shown = values.slice(0, MAX_VALUES_SHOWN).map(showValue).join(', ');
  const hiddenCount = values.length - MAX_VALUES_SHOWN;
  return hiddenCount > 0 ? `${shown} and ${hiddenCount.toLocaleString()} more` : shown;
}

function describeMissing({ folders, fields, values }: MissingParts): string {
  const parts = [
    ...folders.map(name => `folder ${name}`),
    ...fields.map(name => `field ${name}`),
    ...values.map(({ field, value }) => `${field} = ${showValue(value)}`),
  ];
  return listValues(parts);
}

export function RulesPanel({
  kmzData, groups, ruleSet, unreadable, isSaveFailing, onChange, draft, onDraftChange, onAddRule,
}: RulesPanelProps) {
  const rules = ruleSet?.rules;

  const evaluation = useMemo(
    () => (groups && rules ? evaluateRules(groups, rules) : null),
    [groups, rules]
  );

  const setRules = (next: AnnotationRule[]) => {
    if (ruleSet) onChange({ ...ruleSet, rules: next });
  };

  const moveRule = (index: number, offset: number) => {
    if (!rules) return;
    const next = [...rules];
    const [moved] = next.splice(index, 1);
    next.splice(index + offset, 0, moved);
    setRules(next);
  };

  const saveDraft = (rule: AnnotationRule) => {
    if (!rules || !draft) return;
    // Another tab may have changed the list since the editor was opened
    const exists = rules.some(item => item.name === draft.originalName);
    setRules(exists ? rules.map(item => (item.name === draft.originalName ? rule : item)) : [...rules, rule]);
    onDraftChange(null);
  };

  return (
    <section className="rules-panel">
      <div className="panel-header">
        <h2>Rules</h2>
        <RuleTransfer ruleSet={ruleSet} unreadable={unreadable} isLocked={draft !== null} onReplace={onChange} />
      </div>

      {isSaveFailing && (
        <div className="file-error" role="alert">
          The last change could not be saved. Export the rules before closing this page.
        </div>
      )}

      {ruleSet && rules && (
        <div className="rules-content">
          {draft ? (
            <RuleEditor
              initialRule={draft.rule}
              isNew={draft.originalName === null}
              otherNames={rules.map(rule => rule.name).filter(name => name !== draft.originalName)}
              folders={kmzData && kmzData.folders}
              onSave={saveDraft}
              onCancel={() => onDraftChange(null)}
            />
          ) : (
            <>
              <p className="rule-hint">
                {rules.length > 0
                  ? 'From highest to lowest priority: a point goes to the first rule it matches. Points that match none are left out.'
                  : 'No rules yet. Add one here, or load a file and start from one of its folders or values.'}
              </p>

              <ol className="rule-list">
                {rules.map((rule, index) => (
                  <RuleRow
                    key={rule.name}
                    rule={rule}
                    position={index + 1}
                    isLast={index === rules.length - 1}
                    result={evaluation && evaluation.results[index]}
                    missing={kmzData && findMissingParts(rule, kmzData.folders)}
                    onMove={offset => moveRule(index, offset)}
                    onToggle={() => setRules(rules.map(item => (item === rule ? { ...rule, enabled: !rule.enabled } : item)))}
                    onEdit={() => onDraftChange({ rule, originalName: rule.name })}
                    onDelete={() => setRules(rules.filter(item => item !== rule))}
                  />
                ))}
              </ol>

              {evaluation && groups && rules.length > 0 && (
                <p className="rule-totals">
                  {(groups.length - evaluation.leftOutCount).toLocaleString()} points kept,{' '}
                  {evaluation.leftOutCount.toLocaleString()} left out, of {groups.length.toLocaleString()} different
                  points in the file.
                </p>
              )}

              <Button width="auto" onClick={onAddRule}>+ Add rule</Button>

              <label className="prefix-field">
                <span>Only show polygons whose name starts with</span>
                <input
                  type="text"
                  className="text-input"
                  placeholder="Empty shows all of them"
                  value={ruleSet.polygonPrefix}
                  onChange={event => onChange({ ...ruleSet, polygonPrefix: event.target.value })}
                />
              </label>
            </>
          )}
        </div>
      )}
    </section>
  );
}

interface RuleRowProps {
  rule: AnnotationRule;
  position: number;
  isLast: boolean;
  // Null when no file is loaded
  result: RuleResult | null;
  missing: MissingParts | null;
  onMove: (offset: number) => void;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

function RuleRow({ rule, position, isLast, result, missing, onMove, onToggle, onEdit, onDelete }: RuleRowProps) {
  return (
    <li className={`rule-row ${rule.enabled ? '' : 'disabled'}`}>
      <div className="rule-title">
        <input
          type="checkbox"
          aria-label={`Use ${rule.name}`}
          title={rule.enabled ? 'Disable this rule' : 'Enable this rule'}
          checked={rule.enabled}
          onChange={onToggle}
        />
        <span className="rule-position">{position}</span>
        <span className="rule-swatch" style={{ backgroundColor: rule.color }} />
        <strong>{rule.name}</strong>
        {!rule.enabled && <span className="rule-count">disabled</span>}
        {rule.enabled && result && (
          <span className="rule-count">
            {result.matches.length.toLocaleString()} {result.matches.length === 1 ? 'point' : 'points'}
            {result.takenCount > 0 && (
              <span className="tree-meta"> +{result.takenCount.toLocaleString()} taken by rules above</span>
            )}
          </span>
        )}
      </div>

      <dl className="rule-details">
        <dt>In</dt>
        <dd>
          {rule.folders.length > 0 ? rule.folders.map(name => name || '(no folder)').join(', ') : <em>any folder</em>}
          {rule.conditions.length === 0 && <em> (every point)</em>}
        </dd>
        {rule.conditions.map((condition, index) => (
          <React.Fragment key={index}>
            <dt>{condition.field}</dt>
            <dd>{listValues(condition.values)}</dd>
          </React.Fragment>
        ))}
      </dl>

      {missing && <div className="rule-missing">Not in this file: {describeMissing(missing)}</div>}

      <div className="rule-actions">
        <button className="icon-button" title="Higher priority" disabled={position === 1} onClick={() => onMove(-1)}>▲</button>
        <button className="icon-button" title="Lower priority" disabled={isLast} onClick={() => onMove(1)}>▼</button>
        <Button width="auto" variant="outline" onClick={onEdit}>Edit</Button>
        <Button width="auto" variant="outline" requireConfirm confirmText="Delete it?" onClick={onDelete}>Delete</Button>
      </div>
    </li>
  );
}
