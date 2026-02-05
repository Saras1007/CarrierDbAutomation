using CarrierDbApi.Config;
using CarrierDbApi.Models;
using MongoDB.Bson;
using MongoDB.Driver;

namespace CarrierDbApi.Services;

public class CarrierService : ICarrierService
{
    private const string CollCarrier = "Tms_Carrier";
    private const string CollCarrierServiceLevel = "Tms_CarrierServiceLevel";
    private const string CollCompany = "Tms_Company";
    private const string CollCarrierSpecialService = "Tms_CarrierSpecialService";

    public async Task<List<CompanyDto>> GetCompaniesAsync(IMongoClient client, string databaseName, CancellationToken ct = default)
    {
        var db = client.GetDatabase(databaseName);
        var coll = db.GetCollection<BsonDocument>(CollCompany);
        var filter = Builders<BsonDocument>.Filter.Ne("Deleted", true);
        var rawList = await coll.Find(filter).ToListAsync(ct);

        return rawList.Select(doc =>
        {
            var id = doc["_id"].AsObjectId.ToString();
            var companyName = doc.Contains("CompanyName") ? doc["CompanyName"].AsString : null;
            var displayName = !string.IsNullOrWhiteSpace(companyName) ? companyName.Trim() : id;
            return new CompanyDto { Id = id, DisplayName = displayName };
        }).ToList();
    }

    public async Task<List<SpecialServiceDto>> GetSpecialServicesAsync(IMongoClient client, string databaseName, CancellationToken ct = default)
    {
        var db = client.GetDatabase(databaseName);
        var coll = db.GetCollection<BsonDocument>(CollCarrierSpecialService);
        var filter = Builders<BsonDocument>.Filter.Ne("Deleted", true);
        var list = await coll.Find(filter)
            .Project<BsonDocument>(Builders<BsonDocument>.Projection.Include("_id").Include("DisplayName").Include("Name").Include("SystemName").Include("Code"))
            .ToListAsync(ct);

        return list.Select(doc =>
        {
            var id = doc["_id"].AsObjectId.ToString();
            var systemName = doc.Contains("SystemName") ? doc["SystemName"].AsString : (doc.Contains("Code") ? doc["Code"].AsString : (doc.Contains("DisplayName") ? doc["DisplayName"].AsString : id));
            var displayName = doc.Contains("DisplayName") ? doc["DisplayName"].AsString : (doc.Contains("Name") ? doc["Name"].AsString : systemName);
            return new SpecialServiceDto { Id = id, DisplayName = displayName ?? systemName, SystemName = systemName ?? id };
        }).ToList();
    }

    public async Task<CreateCarrierResult> CreateCarrierAsync(IMongoClient client, string databaseName, CreateCarrierPayload payload, DefaultsConfig defaults, CancellationToken ct = default)
    {
        var db = client.GetDatabase(databaseName);
        var carrierColl = db.GetCollection<BsonDocument>(CollCarrier);

        var now = DateTime.UtcNow;
        var createdBy = ObjectId.Parse(defaults.DefaultCreatedBy ?? "5a9a63c78c716d51788dd99d");
        var updatedBy = ObjectId.Parse(defaults.DefaultUpdatedBy ?? "5a9a63c78c716d51788dd99d");
        var companyIds = (payload.CompanyIds ?? new List<string>()).Select(x => ObjectId.Parse(x)).ToList();

        var systemName = !string.IsNullOrWhiteSpace(payload.SystemName) ? payload.SystemName.Trim() : payload.DisplayName.Trim();
        var accountForm = !string.IsNullOrWhiteSpace(payload.AccountForm) ? payload.AccountForm.Trim() : "Tms.Carrier.GenericRate.Account";
        var carrierType = !string.IsNullOrWhiteSpace(payload.CarrierType) ? payload.CarrierType.Trim().ToUpperInvariant() : "LTL";
        if (carrierType != "PARCEL" && carrierType != "LTL" && carrierType != "TL") carrierType = "LTL";

        var specialServicesList = new List<string> { "DocTab" };
        foreach (var s in payload.SpecialServices ?? new List<string>())
        {
            var name = (s ?? "").Trim();
            if (!string.IsNullOrEmpty(name) && !specialServicesList.Contains(name, StringComparer.OrdinalIgnoreCase))
                specialServicesList.Add(name);
        }

        var settings = payload.CarrierSettings;
        var carrierSettingsDoc = new BsonDocument
        {
            ["EnableRateShop"] = settings?.EnableRateShop ?? true,
            ["EnableCustomTrackingNumber"] = settings?.EnableCustomTrackingNumber ?? true,
            ["EnableCustomRates"] = settings?.EnableCustomRates ?? true,
            ["EnableInternational"] = settings?.EnableInternational ?? false,
            ["EnableTracking"] = settings?.EnableTracking ?? false,
            ["EnableSpotQuote"] = settings?.EnableSpotQuote ?? false,
            ["EnableFreightAudit"] = settings?.EnableFreightAudit ?? false,
            ["EnabelShipmentCancel"] = settings?.EnabelShipmentCancel ?? false,
            ["EnableAccounts"] = settings?.EnableAccounts ?? true
        };
        if (!string.IsNullOrWhiteSpace(settings?.TrackingUrl))
            carrierSettingsDoc["TrackingUrl"] = settings.TrackingUrl.Trim();

        var carrierDoc = new BsonDocument
        {
            ["DisplayName"] = payload.DisplayName,
            ["Description"] = payload.Description ?? payload.DisplayName,
            ["SystemCode"] = defaults.SystemCode ?? "generic",
            ["SystemName"] = systemName,
            ["Website"] = payload.Website ?? "",
            ["SCAC"] = payload.Scac ?? "",
            ["Active"] = true,
            ["Deleted"] = false,
            ["CreatedBy"] = createdBy,
            ["CreatedOnUtc"] = now,
            ["UpdatedBy"] = updatedBy,
            ["UpdatedOnUtc"] = now,
            ["LogoUrl"] = payload.LogoUrl ?? "carrier-generic.png",
            ["ServiceLevels"] = BsonNull.Value,
            ["SpecialServices"] = new BsonArray(specialServicesList),
            ["Metadata"] = new BsonDocument("AccountForm", accountForm),
            ["CustomProperties"] = new BsonDocument(),
            ["CarrierType"] = carrierType,
            ["CarrierSettings"] = carrierSettingsDoc,
            ["IsServiceLevel"] = carrierType != "PARCEL",
            ["DefaultLabelType"] = !string.IsNullOrWhiteSpace(payload.DefaultLabelType) ? payload.DefaultLabelType.Trim() : "PDF",
            ["Company_Ids"] = new BsonArray(companyIds)
        };

        await carrierColl.InsertOneAsync(carrierDoc, cancellationToken: ct);
        var carrierId = carrierDoc["_id"].AsObjectId;
        return new CreateCarrierResult { CarrierId = carrierId.ToString() };
    }

    public async Task<AddServiceLevelsResult> AddServiceLevelsAsync(IMongoClient client, string databaseName, string carrierId, List<ServiceLevelPayload> serviceLevels, DefaultsConfig defaults, CancellationToken ct = default)
    {
        var db = client.GetDatabase(databaseName);
        var slColl = db.GetCollection<BsonDocument>(CollCarrierServiceLevel);
        var carrierObjectId = ObjectId.Parse(carrierId);
        var createdBy = ObjectId.Parse(defaults.DefaultCreatedBy ?? "5a9a63c78c716d51788dd99d");
        var updatedBy = ObjectId.Parse(defaults.DefaultUpdatedBy ?? "5a9a63c78c716d51788dd99d");

        var inserted = 0;
        foreach (var sl in serviceLevels)
        {
            var displayName = (sl.DisplayName ?? "").Trim();
            if (string.IsNullOrEmpty(displayName)) continue;

            var systemCode = (sl.SystemCode ?? displayName).Trim();
            var carrierRef = (sl.CarrierReference ?? systemCode).Trim();
            var serviceLevelType = !string.IsNullOrWhiteSpace(sl.ServiceLevelType) ? sl.ServiceLevelType.Trim().ToUpperInvariant() : "LTL";
            if (serviceLevelType != "PARCEL" && serviceLevelType != "LTL" && serviceLevelType != "TL") serviceLevelType = "LTL";

            await slColl.InsertOneAsync(new BsonDocument
            {
                ["Carrier_Id"] = carrierObjectId,
                ["DisplayName"] = displayName,
                ["CreatedBy"] = createdBy,
                ["UpdatedBy"] = updatedBy,
                ["CreatedOnUtc"] = BsonNull.Value,
                ["UpdatedOnUtc"] = BsonNull.Value,
                ["Description"] = (sl.Description ?? displayName).Trim(),
                ["SystemCode"] = systemCode,
                ["CarrierReference"] = carrierRef,
                ["Active"] = true,
                ["Deleted"] = false,
                ["Default"] = sl.Default,
                ["ServiceLevelType"] = serviceLevelType
            }, cancellationToken: ct);
            inserted++;
        }

        return new AddServiceLevelsResult { CarrierId = carrierId, InsertedCount = inserted };
    }

}
