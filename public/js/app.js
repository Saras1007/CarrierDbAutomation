const API = '/api';

function showView(id) {
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  const el = document.getElementById('view-' + id);
  if (el) el.classList.add('active');
  document.querySelectorAll('.sidebar-nav .nav-link[data-view]').forEach((link) => {
    link.classList.toggle('active', link.getAttribute('data-view') === id);
  });
}

function showMessage(containerId, message, isError, useRawHtml) {
  const el = document.getElementById(containerId);
  if (!el) return;
  if (!message) {
    el.innerHTML = '';
    return;
  }
  const content = useRawHtml ? message : escapeHtml(message);
  el.innerHTML = `<div class="alert alert-${isError ? 'error' : 'success'}">${content}</div>`;
}

function escapeHtml(s) {
  if (s == null) return '';
  const div = document.createElement('div');
  div.textContent = s;
  return div.innerHTML;
}

async function getEnvironments() {
  const res = await fetch(API + '/environments');
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

document.querySelectorAll('[data-view]').forEach((el) => {
  el.addEventListener('click', (e) => {
    e.preventDefault();
    const view = el.getAttribute('data-view');
    if (view) showView(view);
  });
});


async function initEnvironments() {
  const { environments } = await getEnvironments();
  const createEnvSel = document.getElementById('create-env');
  const migrateSrcSel = document.getElementById('migrate-src-env');
  const migrateTgtEnvsEl = document.getElementById('migrate-tgt-envs');
  if (createEnvSel) {
    createEnvSel.innerHTML = '<option value="">Select environment</option>' + environments.map((e) => `<option value="${e.id}">${e.label}</option>`).join('');
  }
  if (migrateSrcSel) {
    migrateSrcSel.innerHTML = '<option value="">Select source</option>' + environments.map((e) => `<option value="${e.id}">${e.label}</option>`).join('');
  }
  if (migrateTgtEnvsEl) {
    migrateTgtEnvsEl.innerHTML = environments.map((e) =>
      `<label class="checkbox-item"><input type="checkbox" name="migrate-tgt-env" value="${escapeHtml(e.id)}"><span>${escapeHtml(e.label)}</span></label>`
    ).join('');
    migrateTgtEnvsEl.querySelectorAll('input[name="migrate-tgt-env"]').forEach((el) => {
      el.addEventListener('change', loadMigrateTargetCompanies);
    });
  }
}

// ---------- Create New ----------
const createServiceLevels = [];

document.getElementById('create-connect').addEventListener('click', async () => {
  const envId = document.getElementById('create-env').value;
  const username = document.getElementById('create-username').value.trim();
  const password = document.getElementById('create-password').value;
  showMessage('create-connect-msg', '');
  if (!envId || !username || !password) {
    showMessage('create-connect-msg', 'Please select environment and enter username & password.', true);
    return;
  }
  try {
    const res = await fetch(API + '/connect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ environmentId: envId, username, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showMessage('create-connect-msg', data.error || 'Connection failed', true);
      return;
    }
    showMessage('create-connect-msg', 'Connected.', false);
    document.getElementById('create-carrier-insertion').style.display = 'block';
    const [companiesRes, specialServicesRes] = await Promise.all([
      fetch(API + '/companies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ environmentId: envId, username, password }),
      }),
      fetch(API + '/special-services', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ environmentId: envId, username, password }),
      }),
    ]);
    const companiesData = await companiesRes.json().catch(() => ({}));
    const specialServicesData = await specialServicesRes.json().catch(() => ({}));
    const companiesListEl = document.getElementById('create-companies-list');
    const companiesDebugEl = document.getElementById('create-companies-debug');
    if (companiesRes.ok && companiesData.companies && companiesData.companies.length) {
      companiesListEl.innerHTML = companiesData.companies.map((c) => `<label class="checkbox-item"><input type="checkbox" name="create-company" value="${escapeHtml(c.id)}"><span>${escapeHtml(c.displayName)}</span></label>`).join('');
    } else {
      companiesListEl.innerHTML = '<p class="text-muted">No companies or failed to load.</p>';
    }
    if (companiesData.debug && companiesDebugEl) {
      const d = companiesData.debug;
      companiesDebugEl.innerHTML = '<strong>Debug – first Tms_Company doc:</strong><pre>' + escapeHtml(JSON.stringify(d, null, 2)) + '</pre>';
      companiesDebugEl.style.display = 'block';
    } else if (companiesDebugEl) {
      companiesDebugEl.style.display = 'none';
    }
    const ssListEl = document.getElementById('create-special-services-list');
    if (specialServicesRes.ok && specialServicesData.specialServices && specialServicesData.specialServices.length) {
      ssListEl.innerHTML = specialServicesData.specialServices.map((s) => `<label class="checkbox-item"><input type="checkbox" name="create-special-service" value="${escapeHtml(s.systemName)}"><span>${escapeHtml(s.displayName)}</span></label>`).join('');
    } else {
      ssListEl.innerHTML = '<p class="text-muted">No special services or failed to load.</p>';
    }
    document.getElementById('create-submit').disabled = false;
  } catch (err) {
    showMessage('create-connect-msg', err.message || 'Connection failed', true);
  }
});

document.getElementById('create-sl-add').addEventListener('click', () => {
  const name = document.getElementById('create-sl-name').value.trim();
  const type = document.getElementById('create-sl-type').value.trim() || 'LTL';
  const isDefault = document.getElementById('create-sl-default').checked;
  if (!name) return;
  createServiceLevels.push({ displayName: name, systemCode: name, carrierReference: name, serviceLevelType: type, default: isDefault });
  renderCreateServiceLevels();
  document.getElementById('create-sl-name').value = '';
  document.getElementById('create-sl-default').checked = false;
});

function renderCreateServiceLevels() {
  const ul = document.getElementById('create-service-levels');
  ul.innerHTML = createServiceLevels.map((sl, i) => `<li>${sl.displayName} (${sl.serviceLevelType}) ${sl.default ? '(Default)' : ''} <button type="button" class="btn btn-secondary" data-remove="${i}" style="margin-left:auto;padding:0.2rem 0.5rem;font-size:0.8rem">Remove</button></li>`).join('');
  ul.querySelectorAll('[data-remove]').forEach((btn) => {
    btn.addEventListener('click', () => {
      createServiceLevels.splice(parseInt(btn.getAttribute('data-remove'), 10), 1);
      renderCreateServiceLevels();
    });
  });
}

document.getElementById('create-submit').addEventListener('click', async () => {
  const envId = document.getElementById('create-env').value;
  const username = document.getElementById('create-username').value.trim();
  const password = document.getElementById('create-password').value;
  const displayName = document.getElementById('create-displayName').value.trim();
  if (!envId || !username || !password || !displayName) {
    showMessage('create-result', 'Please connect and enter Display Name.', true);
    return;
  }
  const companyIds = Array.from(document.querySelectorAll('input[name="create-company"]:checked')).map((el) => el.value);
  const specialServices = Array.from(document.querySelectorAll('input[name="create-special-service"]:checked')).map((el) => el.value);
  let serviceLevels = createServiceLevels.slice();
  if (serviceLevels.length === 0) serviceLevels = [{ displayName: 'Standard', systemCode: 'Standard', carrierReference: 'Standard', serviceLevelType: 'LTL', default: true }];

  const payload = {
    displayName,
    description: document.getElementById('create-description').value.trim() || displayName,
    scac: document.getElementById('create-scac').value.trim(),
    website: document.getElementById('create-website').value.trim(),
    logoUrl: document.getElementById('create-logoUrl').value.trim() || 'carrier-generic.png',
    companyIds,
    specialServices,
    serviceLevels,
  };

  showMessage('create-result', '');
  try {
    const res = await fetch(API + '/carriers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ environmentId: envId, username, password, payload }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showMessage('create-result', data.error || 'Create failed', true);
      return;
    }
    showMessage('create-result', `Carrier created. New _id: ${data.carrierId || data.insertedId}`, false);
  } catch (err) {
    showMessage('create-result', err.message || 'Create failed', true);
  }
});

// ---------- Migration ----------
document.getElementById('migrate-preview').addEventListener('click', async () => {
  const envId = document.getElementById('migrate-src-env').value;
  const username = document.getElementById('migrate-src-username').value.trim();
  const password = document.getElementById('migrate-src-password').value;
  const carrierId = document.getElementById('migrate-carrier-id').value.trim();
  showMessage('migrate-preview-msg', '');
  if (!envId || !username || !password || !carrierId) {
    showMessage('migrate-preview-msg', 'Please fill source env, credentials and carrier _id.', true);
    return;
  }
  try {
    const res = await fetch(API + '/migrate/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ environmentId: envId, username, password, carrierId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showMessage('migrate-preview-msg', data.error || 'Preview failed', true);
      return;
    }
    let msg = `Carrier: ${data.carrier.DisplayName} (SCAC: ${data.carrier.SCAC || '—'}). Service levels: ${data.serviceLevelsCount}.`;
    if (data.accountForm) msg += ` AccountForm: ${data.accountForm}.`;
    if (data.entityFormFound !== undefined) msg += data.entityFormFound ? ' Entity form found in source.' : ' Entity form not in source (will require form in target).';
    showMessage('migrate-preview-msg', msg, false);
  } catch (err) {
    showMessage('migrate-preview-msg', err.message || 'Preview failed', true);
  }
});

document.getElementById('migrate-run').addEventListener('click', async () => {
  const sourceEnvId = document.getElementById('migrate-src-env').value;
  const sourceUsername = document.getElementById('migrate-src-username').value.trim();
  const sourcePassword = document.getElementById('migrate-src-password').value;
  const targetEnvIds = Array.from(document.querySelectorAll('input[name="migrate-tgt-env"]:checked')).map((el) => el.value);
  const targetUsername = document.getElementById('migrate-tgt-username').value.trim();
  const targetPassword = document.getElementById('migrate-tgt-password').value;
  const carrierId = document.getElementById('migrate-carrier-id').value.trim();
  const companyIds = Array.from(document.querySelectorAll('input[name="migrate-company"]:checked')).map((el) => el.value);

  if (!sourceEnvId || !sourceUsername || !sourcePassword || !carrierId) {
    showMessage('migrate-result', 'Please fill source env, credentials and carrier _id.', true);
    return;
  }
  if (targetEnvIds.length === 0 || !targetUsername || !targetPassword) {
    showMessage('migrate-result', 'Please select at least one target environment and enter target credentials.', true);
    return;
  }
  showMessage('migrate-result', '');
  try {
    const res = await fetch(API + '/migrate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sourceEnvironmentId: sourceEnvId,
        sourceUsername,
        sourcePassword,
        targetEnvironmentIds: targetEnvIds,
        targetUsername,
        targetPassword,
        carrierId,
        companyIds,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok && res.status !== 207) {
      showMessage('migrate-result', data.error || 'Migration failed', true);
      return;
    }
    const summary = data.summary || {};
    let msg = `Migration: ${summary.success || 0} succeeded, ${summary.failed || 0} failed (preserved _ids).`;
    if (data.results && data.results.length) {
      msg += '<ul class="migrate-results-list">' + data.results.map((r) => {
        if (r.success) {
          return `<li><strong>${escapeHtml(r.targetEnvironmentId)}</strong>: OK — carrier _id ${escapeHtml(r.result.carrierId)}, ${r.result.serviceLevelsCount} service levels</li>`;
        }
        return `<li><strong>${escapeHtml(r.targetEnvironmentId)}</strong>: <span class="error">${escapeHtml(r.error)}</span></li>`;
      }).join('') + '</ul>';
    }
    showMessage('migrate-result', msg, (summary.failed || 0) > 0 && (summary.success || 0) === 0, true);
  } catch (err) {
    showMessage('migrate-result', err.message || 'Migration failed', true);
  }
});

// Load target companies for migration (optional – could be triggered when target env is selected)
async function loadMigrateTargetCompanies() {
  const firstChecked = document.querySelector('input[name="migrate-tgt-env"]:checked');
  const envId = firstChecked ? firstChecked.value : null;
  const username = document.getElementById('migrate-tgt-username').value.trim();
  const password = document.getElementById('migrate-tgt-password').value;
  if (!envId || !username || !password) {
    document.getElementById('migrate-companies-section').style.display = 'none';
    return;
  }
  try {
    const res = await fetch(API + '/companies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ environmentId: envId, username, password }),
    });
    const data = await res.json().catch(() => ({}));
    const listEl = document.getElementById('migrate-companies-list');
    const section = document.getElementById('migrate-companies-section');
    if (res.ok && data.companies && data.companies.length) {
      section.style.display = 'block';
      listEl.innerHTML = data.companies.map((c) => `<label class="checkbox-item"><input type="checkbox" name="migrate-company" value="${escapeHtml(c.id)}"><span>${escapeHtml(c.displayName)}</span></label>`).join('');
    } else {
      section.style.display = 'none';
    }
  } catch (e) {
    document.getElementById('migrate-companies-section').style.display = 'none';
  }
}
document.getElementById('migrate-tgt-username').addEventListener('blur', loadMigrateTargetCompanies);
document.getElementById('migrate-tgt-password').addEventListener('blur', loadMigrateTargetCompanies);

initEnvironments().catch(console.error);
