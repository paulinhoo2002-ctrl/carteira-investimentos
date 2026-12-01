'use strict';

// Núcleo sem efeitos colaterais do launcher: valida mounts e gera configuração WSB como texto.
const fs = require('node:fs');
const path = require('node:path');

const GUEST = Object.freeze({ snapshot: 'C:\\qa\\snapshot', runtime: 'C:\\qa\\runtime', evidence: 'C:\\qa\\evidence', proof: 'C:\\qa\\proof' });

function escapeXml(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function normalizeWindowsPath(value) {
  const normalized = path.win32.normalize(String(value))
    .replace(/^\\\\\?\\UNC\\/i, '\\\\')
    .replace(/^\\\\\?\\/, '');
  const trimmed = normalized.replace(/[\\/]+$/, '');
  return (/^[a-z]:$/i.test(trimmed) ? trimmed + '\\' : trimmed).toLowerCase();
}

function canonicalHostPath(value, allowMissingLeaf = false) {
  try {
    return normalizeWindowsPath(fs.realpathSync.native(value));
  } catch (error) {
    if (!allowMissingLeaf || error.code !== 'ENOENT') throw error;
    const parent = path.dirname(value);
    const leaf = path.basename(value);
    if (!leaf || leaf === '.' || leaf === '..') throw new Error('HOST_MOUNT_PATH_INVALID');
    return normalizeWindowsPath(path.join(fs.realpathSync.native(parent), leaf));
  }
}

function hostPathsOverlap(parent, child) {
  const relative = path.win32.relative(parent, child);
  return relative === '' || (relative !== '..' && !relative.startsWith('..\\') && !path.win32.isAbsolute(relative));
}

function assertDisjointMounts(mounts, { allowMissing = [] } = {}) {
  const missingAllowed = new Set(allowMissing);
  const realPaths = Object.entries(mounts).map(([name, folder]) => {
    if (typeof folder !== 'string' || !path.isAbsolute(folder)) throw new Error('HOST_MOUNT_PATH_INVALID:' + name);
    let missing = false;
    try {
      const stat = fs.lstatSync(folder);
      if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('HOST_MOUNT_DIRECTORY_INVALID:' + name);
    } catch (error) {
      if (error.code !== 'ENOENT' || !missingAllowed.has(name)) throw error;
      missing = true;
      const parent = fs.lstatSync(path.dirname(folder));
      if (!parent.isDirectory() || parent.isSymbolicLink()) throw new Error('HOST_MOUNT_PARENT_INVALID:' + name);
    }
    const requested = normalizeWindowsPath(path.resolve(folder));
    const physical = canonicalHostPath(folder, missing);
    if (requested !== physical) throw new Error('HOST_MOUNT_ALIAS_DENIED:' + name);
    return [name, physical];
  });
  for (let i = 0; i < realPaths.length; i += 1) {
    for (let j = i + 1; j < realPaths.length; j += 1) {
      if (hostPathsOverlap(realPaths[i][1], realPaths[j][1]) || hostPathsOverlap(realPaths[j][1], realPaths[i][1])) {
        throw new Error('HOST_MOUNTS_OVERLAP:' + realPaths[i][0] + ':' + realPaths[j][0]);
      }
    }
  }
}

function assertApprovedEvidenceMount({ root, evidenceHost, snapshotIntegrity }) {
  if (!/^[a-f0-9]{64}$/.test(snapshotIntegrity || '')) throw new Error('SNAPSHOT_INTEGRITY_INVALID');
  const expected = path.resolve(root, '.qa-state', 'sandbox-executor', `evidence-write-${snapshotIntegrity.slice(0, 12)}`);
  if (normalizeWindowsPath(path.resolve(evidenceHost || '')) !== normalizeWindowsPath(expected)) {
    throw new Error('EVIDENCE_DESTINATION_MISMATCH');
  }
  assertDisjointMounts({ evidence: expected });
  return expected;
}

function buildWsb({ snapshotHost, runtimeHost, evidenceHost, proofHost, binding }) {
  if (!proofHost || !evidenceHost) throw new Error('EVIDENCE_AND_PROOF_MOUNTS_REQUIRED');
  if (!/^[a-f0-9]{64}$/.test(binding || '')) throw new Error('BINDING_INVALID');
  assertDisjointMounts({ snapshot: snapshotHost, runtime: runtimeHost, evidence: evidenceHost, proof: proofHost }, { allowMissing: ['proof'] });
  return [
    '<Configuration>',
    '<Networking>Disable</Networking>',
    '<vGPU>Disable</vGPU>',
    '<ProtectedClient>Enable</ProtectedClient>',
    '<ClipboardRedirection>Disable</ClipboardRedirection>',
    '<AudioInput>Disable</AudioInput>',
    '<VideoInput>Disable</VideoInput>',
    '<PrinterRedirection>Disable</PrinterRedirection>',
    '<MappedFolders>',
    `<MappedFolder><HostFolder>${escapeXml(runtimeHost)}</HostFolder><SandboxFolder>${GUEST.runtime}</SandboxFolder><ReadOnly>true</ReadOnly></MappedFolder>`,
    `<MappedFolder><HostFolder>${escapeXml(snapshotHost)}</HostFolder><SandboxFolder>${GUEST.snapshot}</SandboxFolder><ReadOnly>true</ReadOnly></MappedFolder>`,
    `<MappedFolder><HostFolder>${escapeXml(evidenceHost)}</HostFolder><SandboxFolder>${GUEST.evidence}</SandboxFolder><ReadOnly>false</ReadOnly></MappedFolder>`,
    `<MappedFolder><HostFolder>${escapeXml(proofHost)}</HostFolder><SandboxFolder>${GUEST.proof}</SandboxFolder><ReadOnly>false</ReadOnly></MappedFolder>`,
    '</MappedFolders>',
    // O LogonCommand inicia o bootstrap oficial, vinculado ao binding e com rede desabilitada.
    `<LogonCommand><Command>cmd /c "echo boot &gt; ${GUEST.evidence}\\boot-marker.txt &amp; cd /d ${GUEST.snapshot} &amp;&amp; ${GUEST.runtime}\\node.exe ${GUEST.snapshot}\\scripts\\qa\\sandbox-guest-bootstrap.js --expected-binding ${binding} &gt; ${GUEST.evidence}\\bootstrap-stdout.txt 2&gt; ${GUEST.evidence}\\bootstrap-stderr.txt &amp; if errorlevel 1 (echo nonzero &gt; ${GUEST.evidence}\\bootstrap-exit.txt) else (echo zero &gt; ${GUEST.evidence}\\bootstrap-exit.txt)"</Command></LogonCommand>`,
    '</Configuration>',
    '',
  ].join('\n');
}

module.exports = { buildWsb, assertDisjointMounts, assertApprovedEvidenceMount, normalizeWindowsPath, canonicalHostPath, hostPathsOverlap, GUEST };
