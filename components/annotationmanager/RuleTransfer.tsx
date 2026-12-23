import Button from '@/components/ui/Button';
import { UnreadableRules } from '@/hooks/useAnnotationRules';
import { useToast } from '@/providers/ToastProvider';
import { EMPTY_RULE_SET, parseRuleSet, RuleSetError } from '@/utils/annotationRules';
import { AnnotationRuleSet } from '@/utils/interfaces';
import { createLogger } from '@/utils/logger';
import React, { useRef, useState } from 'react';

const log = createLogger('RuleTransfer');

// Real rules take a few KB. Stops the KMZ from being read as text by mistake.
const MAX_FILE_SIZE = 5_000_000;
const MAX_PROBLEMS_SHOWN = 5;

interface RuleTransferProps {
  ruleSet: AnnotationRuleSet | null;
  unreadable: UnreadableRules | null;
  // True while a rule is being edited: replacing the list would lose it
  isLocked: boolean;
  onReplace: (ruleSet: AnnotationRuleSet) => void;
}

function downloadJson(content: unknown, fileName: string) {
  const blob = new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

async function readRulesFile(file: File): Promise<AnnotationRuleSet> {
  if (file.size > MAX_FILE_SIZE) throw new RuleSetError(['It is too big to be a rules file.']);

  let content: unknown;
  try {
    content = JSON.parse(await file.text());
  } catch {
    throw new RuleSetError(['It is not valid JSON.']);
  }
  return parseRuleSet(content);
}

const countRules = (count: number) => `${count} ${count === 1 ? 'rule' : 'rules'}`;

/** Import and export of rules.json, and the way out when the stored rules can't be read. */
export function RuleTransfer({ ruleSet, unreadable, isLocked, onReplace }: RuleTransferProps) {
  const { showToast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [problems, setProblems] = useState<{ fileName: string; list: string[] } | null>(null);
  const [pending, setPending] = useState<{ fileName: string; ruleSet: AnnotationRuleSet } | null>(null);

  const canReplace = ruleSet !== null || unreadable?.stored !== undefined;
  const hasContent = ruleSet === null || ruleSet.rules.length > 0 || ruleSet.polygonPrefix !== '';

  const replaceWith = (next: AnnotationRuleSet, fileName: string) => {
    onReplace(next);
    setPending(null);
    showToast('Rules imported', `${countRules(next.rules.length)} from ${fileName}`, { type: 'success' });
  };

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // so the same file can be picked again
    if (!file) return;

    setProblems(null);
    setPending(null);

    try {
      const imported = await readRulesFile(file);
      if (hasContent) setPending({ fileName: file.name, ruleSet: imported });
      else replaceWith(imported, file.name);
    } catch (err) {
      log.error('Failed to import rules', err);
      const list = err instanceof RuleSetError ? err.problems : ['Something went wrong while reading it.'];
      setProblems({ fileName: file.name, list });
    }
  };

  return (
    <>
      <div className="panel-actions">
        <input ref={inputRef} type="file" accept=".json,application/json" hidden onChange={handleFile} />
        <Button
          variant="outline"
          width="auto"
          disabled={isLocked || !canReplace}
          title={isLocked ? 'Save or cancel the rule you are editing first' : undefined}
          onClick={() => inputRef.current?.click()}
        >
          Import
        </Button>
        <Button
          variant="outline"
          width="auto"
          disabled={!ruleSet}
          onClick={() => downloadJson(ruleSet, 'rules.json')}
        >
          Export
        </Button>
      </div>

      {unreadable && (
        <div className="panel-notice rule-problem" role="alert">
          <p>The saved rules can't be read, and nothing has been changed. {unreadable.reason}</p>
          {canReplace && (
            <div className="panel-actions">
              <Button width="auto" variant="sad" onClick={() => downloadJson(unreadable.stored, 'rules-unreadable.json')}>
                Download them
              </Button>
              <Button width="auto" variant="sad" requireConfirm confirmText="Delete them?" onClick={() => onReplace(EMPTY_RULE_SET)}>
                Start without rules
              </Button>
            </div>
          )}
        </div>
      )}

      {problems && (
        <div className="panel-notice rule-problem" role="alert">
          <p>{problems.fileName} was not imported, and your rules have not changed.</p>
          <ul>
            {problems.list.slice(0, MAX_PROBLEMS_SHOWN).map((problem, index) => <li key={index}>{problem}</li>)}
            {problems.list.length > MAX_PROBLEMS_SHOWN && (
              <li>And {problems.list.length - MAX_PROBLEMS_SHOWN} more problems.</li>
            )}
          </ul>
          <Button width="auto" variant="sad" onClick={() => setProblems(null)}>Close</Button>
        </div>
      )}

      {pending && (
        <div className="panel-notice">
          <p>
            Replace {ruleSet ? `your ${countRules(ruleSet.rules.length)} and polygon prefix` : 'the unreadable rules'} with
            the {countRules(pending.ruleSet.rules.length)} in {pending.fileName}? This can't be undone.
          </p>
          <div className="panel-actions">
            <Button width="auto" variant="danger" disabled={isLocked} onClick={() => replaceWith(pending.ruleSet, pending.fileName)}>
              Replace
            </Button>
            <Button width="auto" variant="sad" onClick={() => setPending(null)}>Cancel</Button>
          </div>
        </div>
      )}
    </>
  );
}
