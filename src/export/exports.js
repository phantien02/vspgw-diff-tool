export function exportJSON(diffTree, stats, nameA, nameB) {
  const data = {
    metadata: {
      fileA: nameA,
      fileB: nameB,
      generatedAt: new Date().toISOString(),
      stats: stats
    },
    diff: diffTree
  };

  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  triggerDownload(blob, `diff-${nameB}.json`);
}

export function exportCSV(diffTree, nameB) {
  const rows = [];
  rows.push(['Path', 'Type', 'Status', 'Value A', 'Value B']);

  function walk(node, path) {
    const currentPath = path ? `${path} > ${node.key || node.identity}` : (node.key || node.identity);
    
    if (node.status !== 'UNCHANGED' && node.status !== 'CHILDREN_MODIFIED') {
        let valA = node.valueA !== null ? String(node.valueA) : '';
        let valB = node.valueB !== null ? String(node.valueB) : '';
        if (node.type === 'array' && node.arrayDiff) {
            valA = node.valueA ? node.valueA.join(' ') : '';
            valB = node.valueB ? node.valueB.join(' ') : '';
        }
        
        // Escape quotes
        valA = valA.replace(/"/g, '""');
        valB = valB.replace(/"/g, '""');
        // Wrap in quotes if contains comma or newline
        valA = valA.match(/[,\n]/) ? `"${valA}"` : valA;
        valB = valB.match(/[,\n]/) ? `"${valB}"` : valB;
        
        rows.push([currentPath, node.type, node.status, valA, valB]);
    }

    if (node.children) {
      for (const child of node.children) {
        walk(child, currentPath);
      }
    }
  }

  walk(diffTree, '');

  const csvContent = rows.map(e => e.join(',')).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `diff-${nameB}.csv`);
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
