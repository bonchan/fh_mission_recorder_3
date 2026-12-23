import { EMPTY_RULE_SET, parseRuleSet } from '@/utils/annotationRules';
import { AnnotationRuleSet } from '@/utils/interfaces';
import { createLogger } from '@/utils/logger';
import { useEffect, useRef, useState } from 'react';

const log = createLogger('useAnnotationRules');

const STORAGE_KEY = 'annotationRules';

export interface UnreadableRules {
  reason: string;
  // What is stored, so it can be downloaded before replacing it. Undefined if
  // Chrome gave nothing back: good rules may still be there, so don't replace them.
  stored: unknown;
}

// Goes through parseRuleSet for a fixed key order, which storage doesn't keep.
// It also throws on rules that couldn't be read back later.
const toText = (value: unknown) => JSON.stringify(parseRuleSet(value));

/** The Annotation Manager rules, saved on every change and shared by all projects. */
export function useAnnotationRules() {
  // null while loading, and while what is stored can't be read
  const [ruleSet, setRuleSet] = useState<AnnotationRuleSet | null>(null);
  const [unreadable, setUnreadable] = useState<UnreadableRules | null>(null);
  const [isSaveFailing, setIsSaveFailing] = useState(false);

  // Saves from this page that storage hasn't reported back yet
  const ownSaves = useRef<string[]>([]);

  useEffect(() => {
    const show = (stored: unknown) => {
      try {
        setRuleSet(stored === undefined ? EMPTY_RULE_SET : parseRuleSet(stored));
        setUnreadable(null);
      } catch (err) {
        log.error('Stored rules are not valid', err);
        setRuleSet(null);
        setUnreadable({ reason: err instanceof Error ? err.message : String(err), stored });
      }
    };

    // Another Annotation Manager tab may change the rules. Skip our own saves:
    // they arrive late and would undo what was typed in the meantime.
    const handleChange = (changes: Record<string, { newValue?: unknown }>) => {
      if (!(STORAGE_KEY in changes)) return;
      const { newValue } = changes[STORAGE_KEY];

      try {
        const ownIndex = ownSaves.current.indexOf(toText(newValue));
        if (ownIndex !== -1) {
          ownSaves.current.splice(0, ownIndex + 1);
          return;
        }
      } catch {
        // Not valid, so not ours: show() reports it
      }
      show(newValue);
    };

    browser.storage.local.onChanged.addListener(handleChange);
    browser.storage.local.get(STORAGE_KEY)
      .then(items => show(items[STORAGE_KEY]))
      .catch(err => {
        log.error('Failed to read the stored rules', err);
        setUnreadable({ reason: 'Chrome could not read them. Try reloading the page.', stored: undefined });
      });

    return () => browser.storage.local.onChanged.removeListener(handleChange);
  }, []);

  const saveRuleSet = async (next: AnnotationRuleSet) => {
    // Storage only reports real changes, so an equal save would never come back
    const text = toText(next);
    const isSame = ruleSet !== null && text === toText(ruleSet);
    if (isSame && !isSaveFailing) return;

    setRuleSet(next);
    setUnreadable(null);
    ownSaves.current.push(text);

    try {
      await browser.storage.local.set({ [STORAGE_KEY]: next });
      setIsSaveFailing(false);
    } catch (err) {
      log.error('Failed to save the rules', err);
      ownSaves.current = ownSaves.current.filter(save => save !== text);
      setIsSaveFailing(true);
    }
  };

  return { ruleSet, unreadable, isSaveFailing, saveRuleSet };
}
