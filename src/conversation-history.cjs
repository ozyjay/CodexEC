/** @typedef {{id: string, entries: readonly {draft: string, ollama?: string}[]}} HistoryRecord */
/** @typedef {{id: string, label: string, description?: string}} HistoryItem */

/**
 * History follows the provider of the first turn, regardless of the model tag.
 * @param {HistoryRecord | undefined} record
 * @param {boolean} isLocal
 * @returns {boolean}
 */
function matchesProvider(record, isLocal) {
  return !!record?.entries[0]?.ollama === isLocal;
}

/**
 * @param {readonly HistoryRecord[]} records
 * @param {string | undefined} activeId
 * @param {boolean} isLocal
 * @returns {HistoryItem[]}
 */
function historyItems(records, activeId, isLocal) {
  return records.filter(record => matchesProvider(record, isLocal)).map(record => ({
    id: record.id,
    label: record.entries[0].draft.trim().replace(/\s+/g, ' ').slice(0, 80),
    description: record.id === activeId ? 'Current conversation' : undefined,
  }));
}

module.exports = { historyItems, matchesProvider };
