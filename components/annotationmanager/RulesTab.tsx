import { FolderList } from '@/components/annotationmanager/FolderList';
import Button from '@/components/ui/Button';
import { KmzData } from '@/utils/interfaces';
import { KmzReadError, readKmzPoints } from '@/utils/kmzReader';
import { createLogger } from '@/utils/logger';
import React, { useRef, useState } from 'react';

const log = createLogger('RulesTab');

interface RulesTabProps {
  kmzData: KmzData | null;
  onLoad: (data: KmzData) => void;
}

export function RulesTab({ kmzData, onLoad }: RulesTabProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState<{ fileName: string; percent: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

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
          <div className="file-status">Only points are read. Nothing is saved: reloading the page clears it.</div>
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

      {kmzData && <FolderList folders={kmzData.folders} />}
    </div>
  );
}
