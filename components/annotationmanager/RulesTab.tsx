import { FolderList } from '@/components/annotationmanager/FolderList';
import { RuleDraft, RulesPanel } from '@/components/annotationmanager/RulesPanel';
import Button from '@/components/ui/Button';
import { UnreadableRules } from '@/hooks/useAnnotationRules';
import { AnnotationRule, AnnotationRuleSet, KmzData, KmzPoint } from '@/utils/interfaces';
import { KmzReadError, readKmzPoints } from '@/utils/kmzReader';
import { createLogger } from '@/utils/logger';
import React, { useRef, useState } from 'react';

const log = createLogger('RulesTab');

// Used in order, so rules look different without picking a colour each time
const RULE_COLORS = ['#2D8CF0', '#19BE6B', '#FF9900', '#E23C39', '#B620E0', '#00C2D1', '#F7D046', '#FF7AB6'];

interface RulesTabProps {
  kmzData: KmzData | null;
  groups: KmzPoint[][] | null;
  onLoad: (data: KmzData) => void;
  ruleSet: AnnotationRuleSet | null;
  unreadable: UnreadableRules | null;
  isSaveFailing: boolean;
  onRuleSetChange: (ruleSet: AnnotationRuleSet) => void;
}

export function RulesTab({ kmzData, groups, onLoad, ruleSet, unreadable, isSaveFailing, onRuleSetChange }: RulesTabProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState<{ fileName: string; percent: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  // The rule being added or edited
  const [draft, setDraft] = useState<RuleDraft | null>(null);
  const canAddRule = ruleSet !== null && draft === null;

  const startRule = (parts: Partial<AnnotationRule> = {}) => {
    const usedColors = ruleSet?.rules.map(rule => rule.color.toUpperCase()) ?? [];
    const color = RULE_COLORS.find(item => !usedColors.includes(item)) ?? RULE_COLORS[usedColors.length % RULE_COLORS.length];
    setDraft({ rule: { name: '', color, enabled: true, folders: [], conditions: [], ...parts }, originalName: null });
  };

  // Without conditions, a rule takes every point of its folders
  const startRuleFromFolder = (folder: string) => {
    startRule({ name: folder, folders: [folder] });
  };

  // Includes the folder: inactive wells have the same fields as active ones
  const startRuleFromValue = (folder: string, field: string, value: string) => {
    startRule({ name: value, folders: [folder], conditions: [{ field, op: 'in', values: [value] }] });
  };

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // so the same file can be picked again
    if (!file) return;

    setError(null);
    setLoading({ fileName: file.name, percent: 0 });

    try {
      onLoad(await readKmzPoints(file, percent => setLoading({ fileName: file.name, percent })));
    } catch (err) {
      log.error('Failed to read file', err);
      const reason = err instanceof KmzReadError ? err.message : 'Something went wrong while reading it.';
      setError(`Could not load ${file.name}. ${reason}`);
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="rules-tab">
      <div className="file-bar">
        <input ref={inputRef} type="file" accept=".kmz,.kml" hidden onChange={handleFile} />
        <Button
          onClick={() => inputRef.current?.click()}
          disabled={loading !== null}
          width="auto"
          style={{ marginBottom: 0, flexShrink: 0 }}
        >
          {kmzData ? 'Load another file' : 'Load KMZ'}
        </Button>

        {loading ? (
          <div className="file-status">
            Loading {loading.fileName}: {loading.percent}%
            <progress value={loading.percent} max={100} />
          </div>
        ) : kmzData ? (
          <div className="file-status">
            <strong>{kmzData.fileName}</strong>: {kmzData.points.length.toLocaleString()} points
            in {kmzData.folders.length} folders, out of {kmzData.placemarkCount.toLocaleString()} elements in the file
          </div>
        ) : (
          <div className="file-status">Only points are read. The file is not saved, so reloading the page clears it. Rules are.</div>
        )}
      </div>

      {error && (
        <div className="file-error" role="alert">
          {error}
          {kmzData && ` ${kmzData.fileName} is still loaded.`}
        </div>
      )}

      {kmzData && kmzData.invalidPointCount > 0 && (
        <div className="file-warning">
          Points left out because their coordinates are not valid: {kmzData.invalidPointCount.toLocaleString()}
        </div>
      )}

      <div className="rules-split">
        <RulesPanel
          kmzData={kmzData}
          groups={groups}
          ruleSet={ruleSet}
          unreadable={unreadable}
          isSaveFailing={isSaveFailing}
          onChange={onRuleSetChange}
          draft={draft}
          onDraftChange={setDraft}
          onAddRule={() => startRule()}
        />

        <section className="file-panel">
          <div className="panel-header">
            <h2>In the file</h2>
          </div>
          {kmzData
            ? (
              <FolderList
                folders={kmzData.folders}
                onAddFolderRule={canAddRule ? startRuleFromFolder : undefined}
                onAddRule={canAddRule ? startRuleFromValue : undefined}
              />
            )
            : <p className="rule-hint">Load the KMZ to see its folders, fields and values.</p>}
        </section>
      </div>
    </div>
  );
}
