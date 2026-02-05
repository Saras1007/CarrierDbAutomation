const { MongoClient } = require('mongodb');

const COLLECTIONS = {
  CARRIER: 'Tms_Carrier',
  CARRIER_SERVICE_LEVEL: 'Tms_CarrierServiceLevel',
  CARRIER_SPECIAL_SERVICE: 'Tms_CarrierSpecialService',
  COMPANY: 'Tms_Company',
  ENTITY_FORM: 'Tms_EntityForm',
};

function buildConnectionUrl(template, username, password) {
  if (!username || !password) {
    throw new Error('Username and password are required');
  }
  const encodedUser = encodeURIComponent(username);
  const encodedPass = encodeURIComponent(password);
  return template
    .replace('<USER>', encodedUser)
    .replace('<PASSWORD>', encodedPass);
}

async function connect(connectionUrlTemplate, username, password) {
  const url = buildConnectionUrl(connectionUrlTemplate, username, password);
  const client = new MongoClient(url);
  await client.connect();
  return client;
}

async function ping(client) {
  const admin = client.db().admin();
  await admin.ping();
}

module.exports = {
  COLLECTIONS,
  buildConnectionUrl,
  connect,
  ping,
};
