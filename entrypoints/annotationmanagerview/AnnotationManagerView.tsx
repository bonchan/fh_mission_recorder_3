import { FilterTab } from '@/components/annotationmanager/FilterTab';
import { RulesTab } from '@/components/annotationmanager/RulesTab';
import { useAnnotationRules } from '@/hooks/useAnnotationRules';
import { groupCopies } from '@/utils/annotationRules';
import { KmzData } from '@/utils/interfaces';
import { useMemo, useState } from 'react';
import './AnnotationManagerView.css';

type TabId = 'rules' | 'filter';

export function AnnotationManagerView() {
  const params = new URLSearchParams(window.location.search);
  const orgId = params.get('orgId') || '';
  const projectId = params.get('projectId') || '';
  const sourceTabId = parseInt(params.get('sourceTabId') || '0');
  const debugMode = params.get('debugMode') === 'true';

  const [activeTab, setActiveTab] = useState<TabId>('rules');

  // Shared by both tabs, and only in memory: reloading the page drops it
  const [kmzData, setKmzData] = useState<KmzData | null>(null);
  const groups = useMemo(() => (kmzData ? groupCopies(kmzData.points) : null), [kmzData]);

  const { ruleSet, unreadable, isSaveFailing, saveRuleSet } = useAnnotationRules();

  // Both panes stay mounted, so switching tabs never loses what was open
  return (
    <div className="app-container">
      <header className="header">
        <div className="title-section">
          <h1>Annotation Manager</h1>

          <nav className="tabs-nav">
            <button
              className={`tab-button ${activeTab === 'rules' ? 'active' : ''}`}
              onClick={() => setActiveTab('rules')}
            >
              Rules
            </button>
            <button
              className={`tab-button ${activeTab === 'filter' ? 'active' : ''}`}
              onClick={() => setActiveTab('filter')}
            >
              Filter
            </button>
          </nav>
        </div>
      </header>

      <main className="content-area">
        <div className="tab-pane" hidden={activeTab !== 'rules'}>
          <RulesTab
            kmzData={kmzData}
            groups={groups}
            onLoad={setKmzData}
            ruleSet={ruleSet}
            unreadable={unreadable}
            isSaveFailing={isSaveFailing}
            onRuleSetChange={saveRuleSet}
          />
        </div>

        <div className="tab-pane" hidden={activeTab !== 'filter'}>
          <FilterTab
            orgId={orgId}
            projectId={projectId}
            sourceTabId={sourceTabId}
            groups={groups}
            ruleSet={ruleSet}
          />
        </div>
      </main>
    </div>
  );
}
