import { FilterTab } from '@/components/annotationmanager/FilterTab';
import { RulesTab } from '@/components/annotationmanager/RulesTab';
import { useState } from 'react';
import './AnnotationManagerView.css';

type TabId = 'rules' | 'filter';

export function AnnotationManagerView() {
  // Not used yet: the Filter tab needs them to read polygons from FlightHub
  const params = new URLSearchParams(window.location.search);
  const orgId = params.get('orgId') || '';
  const projectId = params.get('projectId') || '';
  const sourceTabId = parseInt(params.get('sourceTabId') || '0');
  const debugMode = params.get('debugMode') === 'true';

  const [activeTab, setActiveTab] = useState<TabId>('rules');

  // Both panes stay mounted, so switching tabs never drops the loaded file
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
          <RulesTab />
        </div>

        <div className="tab-pane" hidden={activeTab !== 'filter'}>
          <FilterTab />
        </div>
      </main>
    </div>
  );
}
