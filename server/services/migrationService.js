const { ObjectId } = require('mongodb');
const { COLLECTIONS } = require('./mongo');

const VALID_OBJECTID_HEX = /^[a-fA-F0-9]{24}$/;
const DEFAULT_AUDIT_ID = '5a9a63c78c716d51788dd99d';

function parseAuditId(value, fallback = DEFAULT_AUDIT_ID) {
  const s = value && String(value).trim();
  if (s && VALID_OBJECTID_HEX.test(s)) return new ObjectId(s);
  return new ObjectId(fallback);
}

/**
 * Get entity form from Tms_EntityForm by SystemName (e.g. Metadata.AccountForm from Tms_Carrier).
 */
async function getEntityFormBySystemName(client, systemName) {
  if (!systemName || String(systemName).trim() === '') return null;
  const db = client.db();
  const coll = db.collection(COLLECTIONS.ENTITY_FORM);
  return coll.findOne({
    SystemName: String(systemName).trim(),
    Deleted: { $ne: true },
  });
}

/**
 * Check if entity form exists in target by SystemName.
 */
async function entityFormExistsInTarget(client, systemName) {
  if (!systemName || String(systemName).trim() === '') return true;
  const db = client.db();
  const coll = db.collection(COLLECTIONS.ENTITY_FORM);
  const count = await coll.countDocuments({
    SystemName: String(systemName).trim(),
    Deleted: { $ne: true },
  });
  return count > 0;
}

/**
 * Get Tms_Carrier by _id, Tms_CarrierServiceLevel by Carrier_id (= carrier._id),
 * and Tms_EntityForm by SystemName = carrier.Metadata.AccountForm.
 */
async function getCarrierWithServiceLevelsAndEntityForm(client, carrierId) {
  const db = client.db();
  const carrierColl = db.collection(COLLECTIONS.CARRIER);
  const slColl = db.collection(COLLECTIONS.CARRIER_SERVICE_LEVEL);
  const entityFormColl = db.collection(COLLECTIONS.ENTITY_FORM);

  const carrierIdObj = new ObjectId(carrierId);
  const carrier = await carrierColl.findOne({
    _id: carrierIdObj,
    Deleted: { $ne: true },
  });
  if (!carrier) return null;

  const serviceLevels = await slColl
    .find({ Carrier_Id: carrierIdObj, Deleted: { $ne: true } })
    .toArray();

  const accountForm = carrier.Metadata?.AccountForm;
  let entityForm = null;
  if (accountForm && String(accountForm).trim() !== '') {
    entityForm = await entityFormColl.findOne({
      SystemName: String(accountForm).trim(),
      Deleted: { $ne: true },
    });
  }

  return { carrier, serviceLevels, entityForm, accountForm: accountForm || null };
}

/**
 * Prepare carrier document for insert WITH preserved _id (for migration without changing _ids).
 */
function prepareCarrierDocWithPreservedId(carrier, defaults, options = {}) {
  const now = new Date();
  const createdBy = parseAuditId(options.createdBy || defaults.defaultCreatedBy);
  const updatedBy = parseAuditId(options.updatedBy || defaults.defaultUpdatedBy);

  const { CreatedBy, UpdatedBy, CreatedOnUtc, UpdatedOnUtc, Company_Ids, ...rest } = carrier;
  return {
    ...rest,
    _id: carrier._id,
    CreatedBy: createdBy,
    UpdatedBy: updatedBy,
    CreatedOnUtc: now,
    UpdatedOnUtc: now,
    Company_Ids: Company_Ids != null ? (Array.isArray(Company_Ids) ? [...Company_Ids] : [Company_Ids]) : [],
  };
}

/**
 * Prepare service level document for insert WITH preserved _id and Carrier_Id = carrier._id.
 */
function prepareServiceLevelDocWithPreservedId(sl, carrierIdObj, defaults) {
  const { CreatedBy, UpdatedBy, CreatedOnUtc, UpdatedOnUtc, ...rest } = sl;
  const createdBy = defaults?.defaultCreatedBy ? parseAuditId(defaults.defaultCreatedBy) : (sl.CreatedBy ? new ObjectId(sl.CreatedBy) : new ObjectId());
  const updatedBy = defaults?.defaultUpdatedBy ? parseAuditId(defaults.defaultUpdatedBy) : (sl.UpdatedBy ? new ObjectId(sl.UpdatedBy) : new ObjectId());
  return {
    ...rest,
    _id: sl._id,
    Carrier_Id: carrierIdObj,
    CreatedBy: createdBy,
    UpdatedBy: updatedBy,
    CreatedOnUtc: null,
    UpdatedOnUtc: null,
  };
}

/**
 * Run migration in a transaction on target. Preserves _ids for carrier and service levels.
 * Validates that EntityForm (by Metadata.AccountForm → SystemName) exists in target; if not, copies from source.
 * On any failure, transaction is aborted (rollback).
 */
async function migrateCarrierWithPreservedIds(sourceClient, targetClient, carrierId, defaults, options = {}) {
  const data = await getCarrierWithServiceLevelsAndEntityForm(sourceClient, carrierId);
  if (!data) {
    throw new Error('Carrier not found in source');
  }

  const { carrier, serviceLevels, entityForm, accountForm } = data;

  // Validate: if carrier has Metadata.AccountForm, we need the form in target (or copy it)
  if (accountForm && String(accountForm).trim() !== '') {
    const formExists = await entityFormExistsInTarget(targetClient, accountForm);
    if (!formExists && !entityForm) {
      throw new Error(`Carrier references AccountForm "${accountForm}" but form not found in source and not in target. Cannot migrate.`);
    }
  }

  const targetDb = targetClient.db();
  const carrierColl = targetDb.collection(COLLECTIONS.CARRIER);
  const slColl = targetDb.collection(COLLECTIONS.CARRIER_SERVICE_LEVEL);
  const entityFormColl = targetDb.collection(COLLECTIONS.ENTITY_FORM);

  const carrierIdObj = carrier._id;
  const carrierDoc = prepareCarrierDocWithPreservedId(carrier, defaults, options);

  const runInTransaction = async (session) => {
    // 1. If entity form is required and missing in target, insert it (preserve _id)
    if (accountForm && entityForm) {
      const formExists = await entityFormColl.findOne(
        { SystemName: String(accountForm).trim(), Deleted: { $ne: true } },
        { session }
      );
      if (!formExists) {
        const { CreatedBy, UpdatedBy, CreatedOnUtc, UpdatedOnUtc, ...formRest } = entityForm;
        const now = new Date();
        const createdBy = parseAuditId(defaults?.defaultCreatedBy);
        const updatedBy = parseAuditId(defaults?.defaultUpdatedBy);
        await entityFormColl.insertOne(
          {
            ...formRest,
            _id: entityForm._id,
            CreatedBy: createdBy,
            UpdatedBy: updatedBy,
            CreatedOnUtc: now,
            UpdatedOnUtc: now,
          },
          { session }
        );
      }
    }

    // 2. Check carrier doesn't already exist in target (idempotency / avoid duplicate key)
    const existingCarrier = await carrierColl.findOne({ _id: carrierIdObj }, { session });
    if (existingCarrier) {
      throw new Error(`Carrier with _id ${carrierIdObj.toString()} already exists in target. Migration aborted to avoid duplicate.`);
    }

    // 3. Insert carrier with preserved _id
    await carrierColl.insertOne(carrierDoc, { session });

    // 4. Insert service levels with preserved _ids
    for (const sl of serviceLevels) {
      const existingSl = await slColl.findOne({ _id: sl._id }, { session });
      if (existingSl) {
        throw new Error(`Service level with _id ${sl._id.toString()} already exists in target. Rolling back.`);
      }
      const slDoc = prepareServiceLevelDocWithPreservedId(sl, carrierIdObj, defaults);
      await slColl.insertOne(slDoc, { session });
    }
  };

  const session = targetClient.startSession();
  try {
    await session.withTransaction(async () => {
      await runInTransaction(session);
    });
    return {
      carrierId: carrierIdObj.toString(),
      serviceLevelsCount: serviceLevels.length,
      preservedIds: true,
    };
  } catch (err) {
    // Transaction will be aborted by withTransaction on throw
    throw err;
  } finally {
    await session.endSession();
  }
}

/**
 * Fallback when target MongoDB does not support transactions (e.g. standalone).
 * Inserts carrier + service levels with preserved _ids; on failure deletes what was inserted (rollback).
 */
async function migrateCarrierWithPreservedIdsNoTransaction(sourceClient, targetClient, carrierId, defaults, options = {}) {
  const data = await getCarrierWithServiceLevelsAndEntityForm(sourceClient, carrierId);
  if (!data) {
    throw new Error('Carrier not found in source');
  }

  const { carrier, serviceLevels, entityForm, accountForm } = data;

  if (accountForm && String(accountForm).trim() !== '') {
    const formExists = await entityFormExistsInTarget(targetClient, accountForm);
    if (!formExists && !entityForm) {
      throw new Error(`Carrier references AccountForm "${accountForm}" but form not found in source and not in target.`);
    }
  }

  const targetDb = targetClient.db();
  const carrierColl = targetDb.collection(COLLECTIONS.CARRIER);
  const slColl = targetDb.collection(COLLECTIONS.CARRIER_SERVICE_LEVEL);
  const entityFormColl = targetDb.collection(COLLECTIONS.ENTITY_FORM);

  const carrierIdObj = carrier._id;
  const carrierDoc = prepareCarrierDocWithPreservedId(carrier, defaults, options);

  const insertedSlIds = [];
  let insertedEntityFormId = null;

  try {
    if (accountForm && entityForm) {
      const formExists = await entityFormColl.findOne({ SystemName: String(accountForm).trim(), Deleted: { $ne: true } });
      if (!formExists) {
        const { CreatedBy, UpdatedBy, CreatedOnUtc, UpdatedOnUtc, ...formRest } = entityForm;
        const now = new Date();
        const createdBy = parseAuditId(defaults?.defaultCreatedBy);
        const updatedBy = parseAuditId(defaults?.defaultUpdatedBy);
        await entityFormColl.insertOne({
          ...formRest,
          _id: entityForm._id,
          CreatedBy: createdBy,
          UpdatedBy: updatedBy,
          CreatedOnUtc: now,
          UpdatedOnUtc: now,
        });
        insertedEntityFormId = entityForm._id;
      }
    }

    const existingCarrier = await carrierColl.findOne({ _id: carrierIdObj });
    if (existingCarrier) {
      throw new Error(`Carrier with _id ${carrierIdObj.toString()} already exists in target.`);
    }

    await carrierColl.insertOne(carrierDoc);

    for (const sl of serviceLevels) {
      const existingSl = await slColl.findOne({ _id: sl._id });
      if (existingSl) {
        throw new Error(`Service level with _id ${sl._id.toString()} already exists in target.`);
      }
      const slDoc = prepareServiceLevelDocWithPreservedId(sl, carrierIdObj, defaults);
      await slColl.insertOne(slDoc);
      insertedSlIds.push(sl._id);
    }

    return {
      carrierId: carrierIdObj.toString(),
      serviceLevelsCount: serviceLevels.length,
      preservedIds: true,
    };
  } catch (err) {
    // Rollback: remove service levels, carrier, and entity form (if we inserted it)
    try {
      await slColl.deleteMany({ _id: { $in: insertedSlIds } });
      await carrierColl.deleteOne({ _id: carrierIdObj });
      if (insertedEntityFormId) {
        await entityFormColl.deleteOne({ _id: insertedEntityFormId });
      }
    } catch (rollbackErr) {
      console.error('Rollback failed:', rollbackErr.message);
    }
    throw err;
  }
}

/**
 * Migrate carrier to one target. Uses transaction if supported, else no-transaction with rollback.
 */
async function migrateCarrierToTarget(sourceClient, targetClient, carrierId, defaults, options = {}) {
  try {
    return await migrateCarrierWithPreservedIds(sourceClient, targetClient, carrierId, defaults, options);
  } catch (err) {
    const transactionUnsupported =
      err.code === 267 ||
      err.code === 263 ||
      (err.message && (err.message.includes('Transaction numbers') || err.message.includes('transaction not supported')));
    if (transactionUnsupported) {
      return await migrateCarrierWithPreservedIdsNoTransaction(sourceClient, targetClient, carrierId, defaults, options);
    }
    throw err;
  }
}

/**
 * Migrate carrier from source to multiple target environments.
 * Returns array of { targetEnvironmentId, success, result?, error? }.
 * Each target runs in its own connection; failures do not affect other targets.
 */
async function migrateCarrierToMultipleTargets(
  config,
  sourceEnvironmentId,
  targetEnvironmentIds,
  sourceCredentials,
  targetCredentials,
  carrierId,
  options = {}
) {
  const sourceEnv = config.environments.find((e) => e.id === sourceEnvironmentId);
  if (!sourceEnv) {
    throw new Error('Source environment not found');
  }
  if (!Array.isArray(targetEnvironmentIds) || targetEnvironmentIds.length === 0) {
    throw new Error('At least one target environment is required');
  }

  const { connect } = require('./mongo');
  const defaults = {
    ...config.defaults,
    defaultCreatedBy: config.defaults?.defaultCreatedBy || DEFAULT_AUDIT_ID,
    defaultUpdatedBy: config.defaults?.defaultUpdatedBy || DEFAULT_AUDIT_ID,
  };

  let sourceClient = null;
  try {
    sourceClient = await connect(sourceEnv.connectionUrlTemplate, sourceCredentials.username, sourceCredentials.password);
  } catch (err) {
    throw new Error(`Failed to connect to source: ${err.message}`);
  }

  const results = [];
  const targetClients = [];

  try {
    for (const targetId of targetEnvironmentIds) {
      const targetEnv = config.environments.find((e) => e.id === targetId);
      if (!targetEnv) {
        results.push({ targetEnvironmentId: targetId, success: false, error: 'Environment not found' });
        continue;
      }
      if (targetId === sourceEnvironmentId) {
        results.push({ targetEnvironmentId: targetId, success: false, error: 'Target cannot be same as source' });
        continue;
      }

      let targetClient = null;
      try {
        targetClient = await connect(targetEnv.connectionUrlTemplate, targetCredentials.username, targetCredentials.password);
        targetClients.push(targetClient);

        const targetDefaults = {
          ...defaults,
          defaultCreatedBy: targetEnv.defaultCreatedBy || defaults.defaultCreatedBy,
          defaultUpdatedBy: targetEnv.defaultUpdatedBy || defaults.defaultUpdatedBy,
        };

        const result = await migrateCarrierToTarget(sourceClient, targetClient, carrierId, targetDefaults, options);
        results.push({ targetEnvironmentId: targetId, success: true, result });
      } catch (err) {
        results.push({
          targetEnvironmentId: targetId,
          success: false,
          error: err.message || 'Migration failed',
        });
      }
    }

    return { results };
  } finally {
    if (sourceClient) try { await sourceClient.close(); } catch (e) {}
    for (const c of targetClients) {
      try { await c.close(); } catch (e) {}
    }
  }
}

module.exports = {
  getEntityFormBySystemName,
  entityFormExistsInTarget,
  getCarrierWithServiceLevelsAndEntityForm,
  prepareCarrierDocWithPreservedId,
  prepareServiceLevelDocWithPreservedId,
  migrateCarrierWithPreservedIds,
  migrateCarrierToTarget,
  migrateCarrierToMultipleTargets,
};
