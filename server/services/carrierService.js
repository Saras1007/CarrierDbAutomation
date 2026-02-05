const { ObjectId } = require('mongodb');
const { COLLECTIONS } = require('./mongo');

async function getCompanies(client) {
  const db = client.db();
  const coll = db.collection(COLLECTIONS.COMPANY);
  const cursor = coll.find({ Deleted: { $ne: true } });
  const rawList = await cursor.toArray();

  let debug = null;
  if (rawList.length > 0) {
    const first = rawList[0];
    const { _id, ...rest } = first;
    debug = {
      count: rawList.length,
      firstDocKeys: Object.keys(first),
      firstDoc_id: first._id?.toString(),
      firstDocCompanyName: first.CompanyName,
      firstDocName: first.Name,
      firstDocDisplayName: first.DisplayName,
      firstDocRestSample: JSON.stringify(rest).slice(0, 600),
    };
  }

  const companies = rawList.map((doc) => {
    const id = doc._id.toString();
    const displayName = (doc.CompanyName != null && String(doc.CompanyName).trim() !== '')
      ? String(doc.CompanyName).trim()
      : id;
    return { id, displayName };
  });

  return { companies, debug };
}

async function getSpecialServices(client) {
  const db = client.db();
  const coll = db.collection(COLLECTIONS.CARRIER_SPECIAL_SERVICE);
  const cursor = coll.find({ Deleted: { $ne: true } }).project({
    _id: 1,
    DisplayName: 1,
    Name: 1,
    SystemName: 1,
    Code: 1,
  });
  const list = await cursor.toArray();
  return list.map((doc) => {
    const code = doc.SystemName || doc.Code || doc.DisplayName || doc.Name || doc._id.toString();
    return {
      id: doc._id.toString(),
      displayName: doc.DisplayName || doc.Name || code,
      code,
    };
  });
}

async function createCarrier(client, payload, defaults) {
  const db = client.db();
  const carrierColl = db.collection(COLLECTIONS.CARRIER);
  const serviceLevelColl = db.collection(COLLECTIONS.CARRIER_SERVICE_LEVEL);

  const now = new Date();
  const createdBy = new ObjectId(payload.createdBy || defaults.defaultCreatedBy);
  const updatedBy = new ObjectId(payload.updatedBy || defaults.defaultUpdatedBy);
  const companyIds = (payload.companyIds || []).map((id) => new ObjectId(id));

  const carrierDoc = {
    DisplayName: payload.displayName,
    Description: payload.description || payload.displayName,
    SystemCode: payload.systemCode || defaults.systemCode,
    SystemName: payload.systemName || defaults.systemName,
    Website: payload.website || '',
    SCAC: payload.scac || '',
    Active: payload.active !== false,
    Deleted: false,
    CreatedBy: createdBy,
    CreatedOnUtc: now,
    UpdatedBy: updatedBy,
    UpdatedOnUtc: now,
    LogoUrl: payload.logoUrl || 'carrier-generic.png',
    ServiceLevels: null,
    SpecialServices: payload.specialServices || [],
    Metadata: {
      AccountForm: payload.accountForm || 'Tms.Carrier.GenericRate.Account',
    },
    CustomProperties: payload.customProperties || {},
    CarrierType: payload.carrierType || 'generic',
    CarrierSettings: payload.carrierSettings || {
      EnableRateShop: true,
      EnableCustomTrackingNumber: true,
      EnableCustomRates: true,
      EnableInternational: false,
      EnableTracking: false,
      EnableSpotQuote: false,
      EnableFreightAudit: false,
      EnabelShipmentCancel: false,
      EnableAccounts: true,
    },
    IsServiceLevel: payload.isServiceLevel !== false,
    DefaultLabelType: payload.defaultLabelType || 'PDF',
    Company_Ids: companyIds,
  };

  const insertResult = await carrierColl.insertOne(carrierDoc);
  const carrierId = insertResult.insertedId;

  const serviceLevels = payload.serviceLevels || [];
  if (serviceLevels.length === 0) {
    await serviceLevelColl.insertOne({
      Carrier_Id: carrierId,
      DisplayName: 'Standard',
      CreatedBy: createdBy,
      UpdatedBy: updatedBy,
      CreatedOnUtc: null,
      UpdatedOnUtc: null,
      Description: 'Standard',
      SystemCode: 'Standard',
      CarrierReference: 'Standard',
      Active: true,
      Deleted: false,
      Default: true,
      ServiceLevelType: 'LTL',
    });
  } else {
    for (let i = 0; i < serviceLevels.length; i++) {
      const sl = serviceLevels[i];
      await serviceLevelColl.insertOne({
        Carrier_Id: carrierId,
        DisplayName: sl.displayName || 'Standard',
        CreatedBy: createdBy,
        UpdatedBy: updatedBy,
        CreatedOnUtc: null,
        UpdatedOnUtc: null,
        Description: sl.description || sl.displayName || 'Standard',
        SystemCode: sl.systemCode || sl.displayName || 'Standard',
        CarrierReference: sl.carrierReference || sl.displayName || 'Standard',
        Active: sl.active !== false,
        Deleted: false,
        Default: sl.default === true || (i === 0 && serviceLevels.length === 1),
        ServiceLevelType: sl.serviceLevelType || 'LTL',
      });
    }
  }

  return {
    carrierId: carrierId.toString(),
    insertedId: carrierId.toString(),
  };
}

module.exports = {
  getCompanies,
  getSpecialServices,
  createCarrier,
};
