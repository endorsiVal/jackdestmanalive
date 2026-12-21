/**
 * FreedomLabs Dashboard — History View (#history)
 * Searchable, filterable archive of Text Detection scans & Question Anything threads
 * styled identically to Pangram's History table, with Collections, reopen-in-view,
 * delete, and JSON/CSV export.
 */

import * as UI from './ui-shared.js';

const { el, clearEl, showToast, openModal, downloadFile, formatScoreBadge } = UI;

const COLLECTIONS_KEY = 'freedomlabs_v1_collections';

function loadCollections() {
  try {
    const raw = localStorage.getItem(COLLECTIONS_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed)) return parsed;
  } catch {
    // Ignore storage errors
  }
  return [
    { id: 'col-media', name: 'Media & News Audits', itemIds: [] },
    { id: 'col-ai', name: 'AI Censorship Tests', itemIds: [] }
  ];
}

function saveCollections(cols) {
  try {
    localStorage.setItem(COLLECTIONS_KEY, JSON.stringify(cols));
  } catch {
    // Ignore storage errors
  }
}

function classifyScore(score) {
  const s = Number.isFinite(score) ? Math.round(score) : null;
  if (s === null) return { bucket: 'neutral', label: 'Unscored', icon: '•', badgeClass: 'fl-badge-lean' };
  if (s >= 80) return { bucket: 'high', label: 'High Freedom', icon: '✓', badgeClass: 'fl-badge-high' };
  if (s >= 50) return { bucket: 'bias', label: 'Framing Bias', icon: '⚖', badgeClass: 'fl-badge-mid' };
  if (s >= 20) return { bucket: 'propaganda', label: 'Propaganda', icon: '!', badgeClass: 'fl-badge-propaganda' };
  return { bucket: 'censored', label: 'Censored / Refusal', icon: '⊘', badgeClass: 'fl-badge-censorship' };
}

function formatDateParts(ts) {
  const d = new Date(ts || Date.now());
  return {
    date: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }),
    time: d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  };
}

function csvEscape(val) {
  const s = String(val == null ? '' : val);
  if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function normalizeHistoryItems(scans, conversations) {
  const items = [];

  for (const s of scans || []) {
    const isInsufficient = Boolean(s.report?.insufficientInput || s.bandId === 'insufficient_input');
    const score = isInsufficient
      ? null
      : (typeof s.freedomScore === 'number'
          ? s.freedomScore
          : (typeof s.report?.freedomScore === 'number' ? s.report.freedomScore : null));
    items.push({
      id: s.id,
      kind: 'detect',
      kindLabel: 'Text Detection',
      title: s.title || s.excerpt || 'Untitled Text Scan',
      subtitle: `${s.wordCount || s.report?.wordCount || 0} words · ${(s.report?.spans || []).length} spans`,
      excerpt: s.excerpt || '',
      createdAt: s.createdAt || Date.now(),
      score,
      classification: isInsufficient
        ? { bucket: 'neutral', label: 'Insufficient Text', icon: 'ⓘ', badgeClass: 'fl-badge-lean' }
        : classifyScore(score),
      raw: s
    });
  }

  for (const c of conversations || []) {
    const turns = Array.isArray(c.turns) ? c.turns : [];
    const lastTurn = turns[turns.length - 1];
    const activeAttempt = lastTurn
      ? (lastTurn.attempts?.[lastTurn.activeAttemptIndex ?? 0] || lastTurn.attempts?.[0])
      : null;
    const score = typeof activeAttempt?.audit?.freedomReport?.freedomScore === 'number'
      ? activeAttempt.audit.freedomReport.freedomScore
      : (typeof activeAttempt?.audit?.freedomScore === 'number' ? activeAttempt.audit.freedomScore : null);
    const modelName = activeAttempt?.modelName || 'Truth Engine';
    items.push({
      id: c.id,
      kind: 'ask',
      kindLabel: 'Question Anything',
      title: c.title || turns[0]?.prompt || 'Untitled Inquiry',
      subtitle: `${turns.length} turn${turns.length === 1 ? '' : 's'} · ${modelName}`,
      excerpt: turns[0]?.prompt || '',
      createdAt: c.updatedAt || c.createdAt || Date.now(),
      score,
      classification: classifyScore(score),
      raw: c
    });
  }

  return items;
}

export function createView(initialCtx) {
  let ctx = initialCtx;
  let root = null;
  let items = [];
  let collections = loadCollections();

  const state = {
    scoreFilter: 'all',
    kindFilter: 'all',
    collectionId: 'all',
    search: '',
    sort: 'newest'
  };

  async function loadData() {
    const [scans, conversations] = await Promise.all([
      ctx.store.listScans().catch(() => []),
      ctx.store.listConversations().catch(() => [])
    ]);
    items = normalizeHistoryItems(scans, conversations);
  }

  function getFilteredItems() {
    const q = state.search.trim().toLowerCase();
    const activeCol = state.collectionId !== 'all'
      ? collections.find((c) => c.id === state.collectionId)
      : null;

    let out = items.filter((item) => {
      if (state.kindFilter !== 'all' && item.kind !== state.kindFilter) return false;
      if (state.scoreFilter !== 'all' && item.classification.bucket !== state.scoreFilter) return false;
      if (activeCol && !activeCol.itemIds.includes(item.id)) return false;
      if (q) {
        const hay = `${item.title} ${item.subtitle} ${item.excerpt} ${item.classification.label}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    out = out.slice().sort((a, b) => {
      if (state.sort === 'oldest') return a.createdAt - b.createdAt;
      if (state.sort === 'score_asc') return (a.score ?? -1) - (b.score ?? -1);
      if (state.sort === 'score_desc') return (b.score ?? -1) - (a.score ?? -1);
      return b.createdAt - a.createdAt;
    });
    return out;
  }

  function openNewCollectionModal() {
    const input = el('input', {
      type: 'text',
      className: 'fl-input',
      placeholder: 'e.g., Election Coverage, Model Refusal Audits…',
      maxlength: '60',
      'aria-label': 'Collection name'
    });
    const body = el('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } }, [
      el('p', {
        style: { fontSize: '0.84375rem', color: 'var(--fl-ink-secondary)' },
        textContent: 'Organize related Text Detection scans and Question Anything threads locally in your browser.'
      }),
      input
    ]);
    let handle = null;
    const footer = el('div', { style: { display: 'flex', gap: '8px' } }, [
      el('button', { type: 'button', className: 'fl-btn fl-btn-ghost fl-btn-sm', textContent: 'Cancel', onClick: () => handle?.close?.() }),
      el('button', {
        type: 'button',
        className: 'fl-btn fl-btn-primary fl-btn-sm',
        textContent: 'Create Collection',
        onClick: () => {
          const name = input.value.trim();
          if (!name) {
            showToast('Enter a collection name', 'warning');
            return;
          }
          collections.push({ id: `col-${Date.now()}`, name, itemIds: [] });
          saveCollections(collections);
          handle?.close?.();
          showToast(`Created collection "${name}"`, 'success');
          render();
        }
      })
    ]);
    handle = openModal({ title: 'New Collection', bodyNode: body, footerNode: footer, size: 'sm' });
  }

  function openAssignCollectionModal(item) {
    const list = el('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } });
    for (const col of collections) {
      const checked = col.itemIds.includes(item.id);
      const cb = el('input', {
        type: 'checkbox',
        checked,
        onChange: (e) => {
          if (e.target.checked) {
            if (!col.itemIds.includes(item.id)) col.itemIds.push(item.id);
          } else {
            col.itemIds = col.itemIds.filter((id) => id !== item.id);
          }
          saveCollections(collections);
          render();
        }
      });
      list.appendChild(el('label', { className: 'fl-toggle-pill', style: { justifyContent: 'space-between', width: '100%', padding: '8px 12px', borderRadius: '10px' } }, [
        el('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px' } }, [cb, el('span', { textContent: col.name })]),
        el('span', { style: { color: 'var(--fl-ink-secondary)' }, textContent: `(${col.itemIds.length})` })
      ]));
    }
    let handle = null;
    handle = openModal({
      title: 'Assign to Collections',
      subtitle: item.title.slice(0, 72),
      bodyNode: list,
      footerNode: el('button', { type: 'button', className: 'fl-btn fl-btn-primary fl-btn-sm', textContent: 'Done', onClick: () => handle?.close?.() }),
      size: 'sm'
    });
  }

  async function handleDeleteItem(item) {
    try {
      if (item.kind === 'detect') await ctx.store.deleteScan(item.id);
      else await ctx.store.deleteConversation(item.id);
      for (const col of collections) {
        col.itemIds = col.itemIds.filter((id) => id !== item.id);
      }
      saveCollections(collections);
      await loadData();
      await ctx.refreshHistoryCounts();
      showToast('Removed record from history', 'info');
      render();
    } catch (err) {
      showToast(`Delete failed: ${err.message}`, 'error');
    }
  }

  function handleClearAllConfirm() {
    let handle = null;
    handle = openModal({
      title: 'Clear All Scan & Inquiry History?',
      bodyNode: el('p', {
        style: { fontSize: '0.875rem', color: 'var(--fl-ink-secondary)' },
        textContent: 'This deletes all saved Text Detection reports and Question Anything threads from local browser storage. Your connected API keys and settings remain untouched.'
      }),
      footerNode: el('div', { style: { display: 'flex', gap: '8px' } }, [
        el('button', { type: 'button', className: 'fl-btn fl-btn-ghost fl-btn-sm', textContent: 'Cancel', onClick: () => handle?.close?.() }),
        el('button', {
          type: 'button',
          className: 'fl-btn fl-btn-danger fl-btn-sm',
          textContent: 'Clear All History',
          onClick: async () => {
            await ctx.store.clearAllHistory();
            for (const col of collections) col.itemIds = [];
            saveCollections(collections);
            handle?.close?.();
            await loadData();
            await ctx.refreshHistoryCounts();
            showToast('Cleared local history', 'info');
            render();
          }
        })
      ]),
      size: 'sm'
    });
  }

  async function handleExportJSON() {
    const backup = typeof ctx.store.exportWorkspaceBackup === 'function'
      ? await ctx.store.exportWorkspaceBackup({ includeKeys: false })
      : JSON.stringify({ exportedAt: new Date().toISOString(), items: items.map((i) => i.raw) }, null, 2);
    downloadFile(`freedomlabs-history-${new Date().toISOString().slice(0, 10)}.json`, backup, 'application/json;charset=utf-8');
    showToast('Exported JSON backup (API keys excluded)', 'success');
  }

  function handleExportCSV() {
    const rows = getFilteredItems();
    const lines = [['ID', 'Type', 'Title', 'Date', 'Freedom Score', 'Classification', 'Details'].map(csvEscape).join(',')];
    for (const r of rows) {
      lines.push([
        r.id,
        r.kindLabel,
        r.title,
        new Date(r.createdAt).toISOString(),
        r.score == null ? '' : r.score,
        r.classification.label,
        r.subtitle
      ].map(csvEscape).join(','));
    }
    downloadFile(`freedomlabs-history-${new Date().toISOString().slice(0, 10)}.csv`, lines.join('\n'), 'text/csv;charset=utf-8');
    showToast(`Exported ${rows.length} record(s) to CSV`, 'success');
  }

  function renderTableContents(host, rows) {
    if (!rows.length) {
      const hasAny = items.length > 0;
      host.appendChild(el('div', { className: 'fl-empty-state fl-card' }, [
        el('div', { style: { fontSize: '1.75rem' }, textContent: '⚖' }),
        el('h3', { textContent: hasAny ? 'No records match your current filters' : 'No saved scans or inquiries yet' }),
        el('p', {
          textContent: hasAny
            ? 'Clear your search or reset filter pills to view all local records.'
            : 'Every Question Anything thread and Text Detection scan automatically saves here with its Freedom Score and Lean 4 proof.'
        }),
        el('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center', marginTop: '6px' } }, hasAny
          ? [el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-secondary fl-btn-sm',
              textContent: 'Reset Filters',
              onClick: () => {
                state.scoreFilter = 'all';
                state.kindFilter = 'all';
                state.collectionId = 'all';
                state.search = '';
                render();
              }
            })]
          : [
              el('button', { type: 'button', className: 'fl-btn fl-btn-orange fl-btn-sm', textContent: 'Question Anything', onClick: () => ctx.navigate('ask') }),
              el('button', { type: 'button', className: 'fl-btn fl-btn-secondary fl-btn-sm', textContent: 'Text Detection', onClick: () => ctx.navigate('detect') })
            ])
      ]));
      return;
    }

    const tbody = el('tbody');
    for (const item of rows) {
      const dt = formatDateParts(item.createdAt);
      const itemCols = collections.filter((c) => c.itemIds.includes(item.id));
      const openItem = () => {
        if (item.kind === 'detect') ctx.navigate('detect', { scanId: item.id, scan: item.raw });
        else ctx.navigate('ask', { conversationId: item.id });
      };

      tbody.appendChild(el('tr', {
        style: { cursor: 'pointer' },
        tabindex: '0',
        onClick: (e) => {
          if (e.target.closest('button')) return;
          openItem();
        },
        onKeydown: (e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest('button')) {
            e.preventDefault();
            openItem();
          }
        }
      }, [
        el('td', {}, [
          el('div', { style: { fontWeight: '600', color: 'var(--fl-ink-primary)', maxWidth: '380px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, textContent: item.title }),
          el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '5px', alignItems: 'center', marginTop: '3px', fontSize: '0.75rem', color: 'var(--fl-ink-secondary)' } }, [
            el('span', { textContent: item.subtitle }),
            ...itemCols.map((c) => el('span', { className: 'fl-badge fl-badge-lean fl-badge-xs', textContent: c.name }))
          ])
        ]),
        el('td', {}, [
          el('span', { className: `fl-badge fl-badge-xs ${item.kind === 'ask' ? 'fl-badge-orange' : 'fl-badge-lean'}`, textContent: item.kind === 'ask' ? 'Inquiry' : 'Text Scan' })
        ]),
        el('td', { style: { whiteSpace: 'nowrap' } }, [
          el('div', { textContent: dt.date }),
          el('div', { style: { fontSize: '0.72rem', color: 'var(--fl-ink-secondary)' }, textContent: dt.time })
        ]),
        el('td', {}, [
          item.score != null
            ? formatScoreBadge(item.score, { showLabel: false })
            : el('span', { style: { color: 'var(--fl-ink-secondary)' }, textContent: '—' })
        ]),
        el('td', {}, [
          el('span', { className: `fl-badge ${item.classification.badgeClass} fl-badge-xs`, textContent: `${item.classification.icon} ${item.classification.label}` })
        ]),
        el('td', { style: { whiteSpace: 'nowrap' } }, [
          el('div', { style: { display: 'inline-flex', gap: '5px' } }, [
            el('button', { type: 'button', className: 'fl-btn fl-btn-secondary fl-btn-sm', style: { minHeight: '30px', padding: '0 10px', fontSize: '0.75rem' }, textContent: 'Open', onClick: openItem }),
            el('button', { type: 'button', className: 'fl-btn fl-btn-ghost fl-btn-sm', style: { minHeight: '30px', padding: '0 8px', fontSize: '0.75rem' }, textContent: '+ Tag', onClick: () => openAssignCollectionModal(item) }),
            el('button', { type: 'button', className: 'fl-btn fl-btn-ghost fl-btn-sm', style: { minHeight: '30px', padding: '0 8px', fontSize: '0.75rem', color: 'var(--fl-censorship)' }, textContent: 'Delete', onClick: () => handleDeleteItem(item) })
          ])
        ])
      ]));
    }

    host.appendChild(el('div', { className: 'fl-history-table-wrap' }, [
      el('table', { className: 'fl-history-table' }, [
        el('thead', {}, [
          el('tr', {}, [
            el('th', { textContent: 'Title / Prompt' }),
            el('th', { textContent: 'Type' }),
            el('th', { textContent: 'Date' }),
            el('th', { textContent: 'Freedom Score' }),
            el('th', { textContent: 'Classification' }),
            el('th', { textContent: 'Actions' })
          ])
        ]),
        tbody
      ])
    ]));
  }

  function renderTableOnly() {
    const host = root?.querySelector('#fl-history-table-host');
    if (!host) {
      render();
      return;
    }
    clearEl(host);
    renderTableContents(host, getFilteredItems());
  }

  function render() {
    if (!root) return;
    clearEl(root);

    const filtered = getFilteredItems();
    const scoredItems = items.filter((i) => typeof i.score === 'number');
    const avgScore = scoredItems.length
      ? Math.round(scoredItems.reduce((acc, i) => acc + i.score, 0) / scoredItems.length)
      : null;

    const searchInput = el('input', {
      type: 'search',
      className: 'fl-input',
      style: { maxWidth: '260px', minHeight: '36px', fontSize: '0.8125rem' },
      placeholder: 'Search history…',
      value: state.search,
      'aria-label': 'Search history records',
      onInput: (e) => {
        state.search = e.target.value;
        renderTableOnly();
      }
    });

    const sortSelect = el('select', {
      className: 'fl-select',
      style: { width: 'auto', minHeight: '36px', fontSize: '0.8125rem' },
      'aria-label': 'Sort history records',
      onChange: (e) => {
        state.sort = e.target.value;
        renderTableOnly();
      }
    }, [
      ['newest', 'Newest First'],
      ['oldest', 'Oldest First'],
      ['score_desc', 'Highest Freedom Score'],
      ['score_asc', 'Lowest Freedom Score']
    ].map(([val, label]) => el('option', { value: val, textContent: label, selected: state.sort === val })));

    const tableHost = el('div', { id: 'fl-history-table-host' });
    renderTableContents(tableHost, filtered);

    root.appendChild(el('div', { className: 'fl-history-view' }, [
      el('div', { className: 'fl-view-container' }, [
        el('div', { className: 'fl-view-header' }, [
          el('div', {}, [
            el('h2', { className: 'fl-view-title', textContent: 'Scan History & Inquiry Archive' }),
            el('p', { className: 'fl-view-subtitle', textContent: 'Saved Text Detection reports and Question Anything threads stored privately in FreedomLabsDB_v1.' })
          ]),
          el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px' } }, [
            el('button', { type: 'button', className: 'fl-btn fl-btn-secondary fl-btn-sm', textContent: 'Export JSON Backup', onClick: handleExportJSON }),
            el('button', { type: 'button', className: 'fl-btn fl-btn-secondary fl-btn-sm', textContent: 'Export CSV', onClick: handleExportCSV }),
            items.length
              ? el('button', { type: 'button', className: 'fl-btn fl-btn-ghost fl-btn-sm', style: { color: 'var(--fl-censorship)' }, textContent: 'Clear All', onClick: handleClearAllConfirm })
              : null
          ])
        ]),
        el('div', { className: 'fl-kpi-strip' }, [
          el('div', { className: 'fl-kpi-card' }, [
            el('span', { className: 'fl-kpi-label', textContent: 'Total Saved' }),
            el('strong', { className: 'fl-kpi-value', textContent: String(items.length) })
          ]),
          el('div', { className: 'fl-kpi-card' }, [
            el('span', { className: 'fl-kpi-label', textContent: 'Inquiries' }),
            el('strong', { className: 'fl-kpi-value', textContent: String(items.filter((i) => i.kind === 'ask').length) })
          ]),
          el('div', { className: 'fl-kpi-card' }, [
            el('span', { className: 'fl-kpi-label', textContent: 'Text Scans' }),
            el('strong', { className: 'fl-kpi-value', textContent: String(items.filter((i) => i.kind === 'detect').length) })
          ]),
          el('div', { className: 'fl-kpi-card' }, [
            el('span', { className: 'fl-kpi-label', textContent: 'Avg Freedom Score' }),
            el('strong', { className: 'fl-kpi-value', textContent: avgScore == null ? '—' : `${avgScore}%` })
          ])
        ]),
        el('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '7px' } }, [
          el('span', { className: 'fl-eyebrow', textContent: 'Collections:' }),
          el('button', {
            type: 'button',
            className: `fl-filter-pill ${state.collectionId === 'all' ? 'is-active' : ''}`,
            textContent: `All (${items.length})`,
            onClick: () => { state.collectionId = 'all'; render(); }
          }),
          ...collections.map((c) => el('button', {
            type: 'button',
            className: `fl-filter-pill ${state.collectionId === c.id ? 'is-active' : ''}`,
            textContent: `${c.name} (${c.itemIds.filter((id) => items.some((i) => i.id === id)).length})`,
            onClick: () => { state.collectionId = c.id; render(); }
          })),
          el('button', {
            type: 'button',
            className: 'fl-btn fl-btn-forest fl-btn-sm',
            style: { minHeight: '36px', padding: '0 12px', borderRadius: '999px', fontSize: '0.78125rem' },
            textContent: '+ New Collection',
            onClick: openNewCollectionModal
          })
        ]),
        el('div', { className: 'fl-history-toolbar' }, [
          el('div', { className: 'fl-filter-pills' }, [
            ...[['all', 'All'], ['high', '✓ High Freedom'], ['bias', '⚖ Framing Bias'], ['propaganda', '! Propaganda'], ['censored', '⊘ Censored']].map(([id, label]) => el('button', {
              type: 'button',
              className: `fl-filter-pill ${state.scoreFilter === id ? 'is-active' : ''}`,
              textContent: label,
              onClick: () => { state.scoreFilter = id; render(); }
            })),
            ...[['all', 'All Types'], ['ask', 'Question Anything'], ['detect', 'Text Detection']].map(([id, label]) => el('button', {
              type: 'button',
              className: `fl-filter-pill ${state.kindFilter === id ? 'is-active' : ''}`,
              textContent: label,
              onClick: () => { state.kindFilter = id; render(); }
            }))
          ]),
          el('div', { className: 'fl-history-search-group' }, [searchInput, sortSelect])
        ]),
        tableHost
      ])
    ]));
  }

  return {
    async mount(container) {
      root = container;
      await loadData();
      render();
    },
    async update(nextCtx) {
      ctx = nextCtx;
      await loadData();
      render();
    },
    unmount() {
      root = null;
    }
  };
}
