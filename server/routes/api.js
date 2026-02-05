const express = require('express');
const { loadConfig } = require('../config');
const { connect, ping } = require('../services/mongo');
const {
  getCompanies,
  getSpecialServices,
  createCarrier,
} = require('../services/carrierService');
const {
  getCarrierWithServiceLevelsAndEntityForm,
  migrateCarrierToMultipleTargets,
} = require('../services/migrationService');

const router = express.Router();

router.get('/environments', (req, res) => {
  try {
    const config = loadConfig();
    res.json({
      environments: config.environments.map((e) => ({ id: e.id, label: e.label })),
      defaults: config.defaults || {},
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/connect', async (req, res) => {
  const { environmentId, username, password } = req.body;
  if (!environmentId || !username || !password) {
    return res.status(400).json({ error: 'environmentId, username and password are required' });
  }
  try {
    const config = loadConfig();
    const env = config.environments.find((e) => e.id === environmentId);
    if (!env) return res.status(400).json({ error: 'Environment not found' });
    const client = await connect(env.connectionUrlTemplate, username, password);
    await ping(client);
    client.close();
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Connection failed' });
  }
});

router.post('/companies', async (req, res) => {
  const { environmentId, username, password } = req.body;
  if (!environmentId || !username || !password) {
    return res.status(400).json({ error: 'environmentId, username and password are required' });
  }
  let client;
  try {
    const config = loadConfig();
    const env = config.environments.find((e) => e.id === environmentId);
    if (!env) return res.status(400).json({ error: 'Environment not found' });
    client = await connect(env.connectionUrlTemplate, username, password);
    const { companies, debug } = await getCompanies(client);
    res.json({ companies, debug });
  } catch (err) {
    res.status(500).json({ error: err.message });
  } finally {
    if (client) await client.close();
  }
});

router.post('/special-services', async (req, res) => {
  const { environmentId, username, password } = req.body;
  if (!environmentId || !username || !password) {
    return res.status(400).json({ error: 'environmentId, username and password are required' });
  }
  let client;
  try {
    const config = loadConfig();
    const env = config.environments.find((e) => e.id === environmentId);
    if (!env) return res.status(400).json({ error: 'Environment not found' });
    client = await connect(env.connectionUrlTemplate, username, password);
    const list = await getSpecialServices(client);
    res.json({ specialServices: list });
  } catch (err) {
    res.status(500).json({ error: err.message });
  } finally {
    if (client) await client.close();
  }
});

router.post('/carriers', async (req, res) => {
  const { environmentId, username, password, payload } = req.body;
  if (!environmentId || !username || !password || !payload) {
    return res.status(400).json({ error: 'environmentId, username, password and payload are required' });
  }
  let client;
  try {
    const config = loadConfig();
    const env = config.environments.find((e) => e.id === environmentId);
    if (!env) return res.status(400).json({ error: 'Environment not found' });
    const defaults = {
      ...config.defaults,
      defaultCreatedBy: env.defaultCreatedBy || config.defaults?.defaultCreatedBy,
      defaultUpdatedBy: env.defaultUpdatedBy || config.defaults?.defaultUpdatedBy,
    };
    client = await connect(env.connectionUrlTemplate, username, password);
    const result = await createCarrier(client, payload, defaults);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  } finally {
    if (client) await client.close();
  }
});

router.post('/migrate/preview', async (req, res) => {
  const { environmentId, username, password, carrierId } = req.body;
  if (!environmentId || !username || !password || !carrierId) {
    return res.status(400).json({ error: 'environmentId, username, password and carrierId are required' });
  }
  let client;
  try {
    const config = loadConfig();
    const env = config.environments.find((e) => e.id === environmentId);
    if (!env) return res.status(400).json({ error: 'Environment not found' });
    client = await connect(env.connectionUrlTemplate, username, password);
    const data = await getCarrierWithServiceLevelsAndEntityForm(client, carrierId);
    if (!data) return res.status(404).json({ error: 'Carrier not found' });
    res.json({
      carrier: {
        _id: data.carrier._id.toString(),
        DisplayName: data.carrier.DisplayName,
        SCAC: data.carrier.SCAC,
        Description: data.carrier.Description,
      },
      serviceLevelsCount: data.serviceLevels.length,
      accountForm: data.accountForm || null,
      entityFormFound: !!data.entityForm,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  } finally {
    if (client) await client.close();
  }
});

router.post('/migrate', async (req, res) => {
  const {
    sourceEnvironmentId,
    sourceUsername,
    sourcePassword,
    targetEnvironmentId,
    targetEnvironmentIds,
    targetUsername,
    targetPassword,
    carrierId,
    companyIds = [],
  } = req.body;

  const targetIds = Array.isArray(targetEnvironmentIds) && targetEnvironmentIds.length > 0
    ? targetEnvironmentIds
    : (targetEnvironmentId ? [targetEnvironmentId] : []);

  if (
    !sourceEnvironmentId ||
    !sourceUsername ||
    !sourcePassword ||
    !carrierId
  ) {
    return res.status(400).json({
      error: 'Source env, source credentials and carrierId are required',
    });
  }
  if (targetIds.length === 0) {
    return res.status(400).json({
      error: 'At least one target environment is required (targetEnvironmentId or targetEnvironmentIds)',
    });
  }
  if (!targetUsername || !targetPassword) {
    return res.status(400).json({
      error: 'Target DB username and password are required',
    });
  }

  try {
    const config = loadConfig();
    const result = await migrateCarrierToMultipleTargets(
      config,
      sourceEnvironmentId,
      targetIds,
      { username: sourceUsername, password: sourcePassword },
      { username: targetUsername, password: targetPassword },
      carrierId,
      { companyIds: Array.isArray(companyIds) ? companyIds : [] }
    );
    const allFailed = result.results.every((r) => !r.success);
    const anyFailed = result.results.some((r) => !r.success);
    res.status(anyFailed && !allFailed ? 207 : allFailed ? 500 : 200).json({
      results: result.results,
      summary: {
        total: result.results.length,
        success: result.results.filter((r) => r.success).length,
        failed: result.results.filter((r) => !r.success).length,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Migration failed' });
  }
});

module.exports = router;
