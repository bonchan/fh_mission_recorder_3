import { OptionPicker } from '@/components/annotationmanager/OptionPicker';
import Button from '@/components/ui/Button';
import Select from '@/components/ui/Select';
import { collectFields, findRuleProblem } from '@/utils/annotationRules';
import { AnnotationRule, KmzFolder, RuleCondition } from '@/utils/interfaces';
import { useMemo, useState } from 'react';

interface RuleEditorProps {
  initialRule: AnnotationRule;
  isNew: boolean;
  otherNames: string[];
  // Null when no file is loaded
  folders: KmzFolder[] | null;
  onSave: (rule: AnnotationRule) => void;
  onCancel: () => void;
}

function describeConditions(count: number): string {
  if (count === 0) return 'none, so every point in the folders matches';
  if (count === 1) return 'a point needs one of the values';
  return 'a point must match all of them, each with one of its values';
}

export function RuleEditor({ initialRule, isNew, otherNames, folders, onSave, onCancel }: RuleEditorProps) {
  const [rule, setRule] = useState(initialRule);
  const [problem, setProblem] = useState<string | null>(null);

  const fields = useMemo(
    () => (folders ? collectFields(folders, rule.folders) : null),
    [folders, rule.folders]
  );

  const update = (changes: Partial<AnnotationRule>) => {
    setRule({ ...rule, ...changes });
    setProblem(null);
  };

  const updateCondition = (index: number, changes: Partial<RuleCondition>) => {
    update({
      conditions: rule.conditions.map((item, i) => (i === index ? { ...item, ...changes } : item)),
    });
  };

  const handleSave = () => {
    const found = findRuleProblem(rule, otherNames);
    if (found) setProblem(found);
    else onSave({ ...rule, name: rule.name.trim() });
  };

  return (
    <div className="rule-editor">
      <h3>{isNew ? 'New rule' : `Edit "${initialRule.name}"`}</h3>

      <div className="rule-editor-row">
        <input
          type="color"
          aria-label="Colour"
          value={rule.color}
          onChange={event => update({ color: event.target.value })}
        />
        <input
          type="text"
          className="text-input"
          aria-label="Name"
          placeholder="Name"
          value={rule.name}
          onChange={event => update({ name: event.target.value })}
        />
      </div>

      {!folders && <p className="rule-hint">Load a file to pick folders, fields and values.</p>}

      <h4>Folders: {rule.folders.length > 0 ? `${rule.folders.length} selected` : 'any folder'}</h4>
      <OptionPicker
        options={folders && folders.map(folder => folder.name)}
        selected={rule.folders}
        onChange={selected => update({ folders: selected })}
        searchPlaceholder="Search folders"
      />

      <h4>Conditions: {describeConditions(rule.conditions.length)}</h4>
      {rule.conditions.map((condition, index) => (
        <ConditionEditor
          // Conditions have no identity of their own, and the list is short
          key={`${index}/${rule.conditions.length}`}
          condition={condition}
          fields={fields}
          onChange={changes => updateCondition(index, changes)}
          onRemove={() => update({ conditions: rule.conditions.filter((_, i) => i !== index) })}
        />
      ))}
      <Button
        variant="outline"
        width="auto"
        disabled={!folders}
        onClick={() => update({ conditions: [...rule.conditions, { field: '', op: 'in', values: [] }] })}
      >
        + Add condition
      </Button>

      {problem && <div className="rule-problem" role="alert">{problem}</div>}

      <div className="rule-editor-row">
        <Button width="auto" onClick={handleSave}>Save rule</Button>
        <Button width="auto" variant="sad" onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  );
}

interface ConditionEditorProps {
  condition: RuleCondition;
  fields: Map<string, Map<string, number>> | null;
  onChange: (changes: Partial<RuleCondition>) => void;
  onRemove: () => void;
}

function ConditionEditor({ condition, fields, onChange, onRemove }: ConditionEditorProps) {
  const { field, values } = condition;

  const fieldOptions = [...(fields?.keys() ?? [])].map(name => ({ label: name, value: name }));
  if (!field) fieldOptions.unshift({ label: 'Pick a field', value: '' });
  else if (!fields?.has(field)) {
    fieldOptions.unshift({ label: fields ? `${field} (not in this file)` : field, value: field });
  }

  // Most common first
  const valueOptions = useMemo(
    () => fields && [...(fields.get(field) ?? [])].sort((a, b) => b[1] - a[1]).map(([value]) => value),
    [fields, field]
  );

  return (
    <div className="condition-editor">
      <div className="rule-editor-row">
        <Select value={field} options={fieldOptions} onChange={name => onChange({ field: name, values: [] })} />
        <button className="icon-button" title="Remove condition" onClick={onRemove}>✕</button>
      </div>
      {field && (
        <OptionPicker
          key={field}
          options={valueOptions}
          selected={values}
          onChange={selected => onChange({ values: selected })}
          searchPlaceholder={`Search ${field}`}
        />
      )}
    </div>
  );
}
