using CarrierDbApi.Config;
using CarrierDbApi.Models;
using MongoDB.Bson;
using MongoDB.Driver;

namespace CarrierDbApi.Services;

public class MigrationService : IMigrationService
{
    private const string CollCarrier = "Tms_Carrier";
    private const string CollCarrierServiceLevel = "Tms_CarrierServiceLevel";
    private const string CollEntityForm = "Tms_EntityForm";
    private const string DefaultAuditId = "5a9a63c78c716d51788dd99d";

    private static bool IsValidObjectIdHex(string? s) =>
        !string.IsNullOrWhiteSpace(s) && s.Trim().Length == 24 && s.Trim().All(c => "0123456789abcdefABCDEF".Contains(c));

    private static ObjectId ParseAuditId(string? value)
    {
        var s = value?.Trim();
        if (IsValidObjectIdHex(s)) return ObjectId.Parse(s!);
        return ObjectId.Parse(DefaultAuditId);
    }

    public async Task<MigrationPreviewResult?> GetCarrierPreviewAsync(IMongoClient client, string databaseName, string carrierId, CancellationToken ct = default)
    {
        var db = client.GetDatabase(databaseName);
        var carrierColl = db.GetCollection<BsonDocument>(CollCarrier);
        var filter = Builders<BsonDocument>.Filter.And(
            Builders<BsonDocument>.Filter.Eq("_id", ObjectId.Parse(carrierId)),
            Builders<BsonDocument>.Filter.Ne("Deleted", true));
        var carrier = await carrierColl.Find(filter).FirstOrDefaultAsync(ct);
        if (carrier == null) return null;

        var slColl = db.GetCollection<BsonDocument>(CollCarrierServiceLevel);
        var slFilter = Builders<BsonDocument>.Filter.And(
            Builders<BsonDocument>.Filter.Eq("Carrier_Id", carrier["_id"].AsObjectId),
            Builders<BsonDocument>.Filter.Ne("Deleted", true));
        var serviceLevels = await slColl.Find(slFilter).ToListAsync(ct);

        return new MigrationPreviewResult
        {
            CarrierId = carrier["_id"].AsObjectId.ToString(),
            DisplayName = carrier.Contains("DisplayName") ? carrier["DisplayName"].AsString : "",
            Scac = carrier.Contains("SCAC") ? carrier["SCAC"].AsString : null,
            Description = carrier.Contains("Description") ? carrier["Description"].AsString : null,
            ServiceLevelsCount = serviceLevels.Count
        };
    }

    public async Task<MigrationResult> MigrateCarrierAsync(IMongoClient sourceClient, IMongoClient targetClient, string sourceDb, string targetDb, string carrierId, DefaultsConfig targetDefaults, List<string> companyIds, CancellationToken ct = default)
    {
        var sourceDatabase = sourceClient.GetDatabase(sourceDb);
        var targetDatabase = targetClient.GetDatabase(targetDb);
        var carrierCollSource = sourceDatabase.GetCollection<BsonDocument>(CollCarrier);
        var slCollSource = sourceDatabase.GetCollection<BsonDocument>(CollCarrierServiceLevel);
        var entityFormCollSource = sourceDatabase.GetCollection<BsonDocument>(CollEntityForm);
        var carrierCollTarget = targetDatabase.GetCollection<BsonDocument>(CollCarrier);
        var slCollTarget = targetDatabase.GetCollection<BsonDocument>(CollCarrierServiceLevel);
        var entityFormCollTarget = targetDatabase.GetCollection<BsonDocument>(CollEntityForm);

        var carrierFilter = Builders<BsonDocument>.Filter.And(
            Builders<BsonDocument>.Filter.Eq("_id", ObjectId.Parse(carrierId)),
            Builders<BsonDocument>.Filter.Ne("Deleted", true));
        var carrier = await carrierCollSource.Find(carrierFilter).FirstOrDefaultAsync(ct);
        if (carrier == null) throw new InvalidOperationException("Carrier not found in source");

        var slFilter = Builders<BsonDocument>.Filter.And(
            Builders<BsonDocument>.Filter.Eq("Carrier_Id", carrier["_id"].AsObjectId),
            Builders<BsonDocument>.Filter.Ne("Deleted", true));
        var serviceLevels = await slCollSource.Find(slFilter).ToListAsync(ct);

        var now = DateTime.UtcNow;
        var createdBy = ParseAuditId(targetDefaults?.DefaultCreatedBy);
        var updatedBy = ParseAuditId(targetDefaults?.DefaultUpdatedBy);

        // Entity form: if carrier has Metadata.AccountForm, ensure Tms_EntityForm exists in target (by SystemName). If not present in target, copy from source with same _id.
        string? accountForm = null;
        if (carrier.Contains("Metadata") && carrier["Metadata"].IsBsonDocument)
        {
            var meta = carrier["Metadata"].AsBsonDocument;
            if (meta.Contains("AccountForm") && !meta["AccountForm"].IsBsonNull)
                accountForm = meta["AccountForm"].ToString().Trim();
        }
        if (!string.IsNullOrEmpty(accountForm))
        {
            var formExistsInTarget = await entityFormCollTarget.Find(
                Builders<BsonDocument>.Filter.And(
                    Builders<BsonDocument>.Filter.Eq("SystemName", accountForm),
                    Builders<BsonDocument>.Filter.Ne("Deleted", true))).FirstOrDefaultAsync(ct);
            if (formExistsInTarget == null)
            {
                var entityFormSource = await entityFormCollSource.Find(
                    Builders<BsonDocument>.Filter.And(
                        Builders<BsonDocument>.Filter.Eq("SystemName", accountForm),
                        Builders<BsonDocument>.Filter.Ne("Deleted", true))).FirstOrDefaultAsync(ct);
                if (entityFormSource == null)
                    throw new InvalidOperationException($"Carrier references AccountForm \"{accountForm}\" but form not found in source. Cannot migrate.");
                // Copy entity form to target with same _id, only overwrite audit fields
                var formId = entityFormSource["_id"];
                var existingFormInTarget = await entityFormCollTarget.Find(Builders<BsonDocument>.Filter.Eq("_id", formId)).FirstOrDefaultAsync(ct);
                if (existingFormInTarget == null)
                {
                    var newForm = new BsonDocument { ["_id"] = formId };
                    foreach (var e in entityFormSource)
                    {
                        if (e.Name == "_id") continue;
                        if (e.Name == "CreatedBy") { newForm["CreatedBy"] = createdBy; continue; }
                        if (e.Name == "UpdatedBy") { newForm["UpdatedBy"] = updatedBy; continue; }
                        if (e.Name == "CreatedOnUtc") { newForm["CreatedOnUtc"] = now; continue; }
                        if (e.Name == "UpdatedOnUtc") { newForm["UpdatedOnUtc"] = now; continue; }
                        newForm[e.Name] = e.Value.Clone();
                    }
                    if (!newForm.Contains("Deleted")) newForm["Deleted"] = false;
                    await entityFormCollTarget.InsertOneAsync(newForm, cancellationToken: ct);
                }
            }
        }

        // Preserve _ids: carrier and service levels keep the same _id in target as in source
        var carrierIdObj = carrier["_id"].AsObjectId;
        var existingCarrier = await carrierCollTarget.Find(Builders<BsonDocument>.Filter.Eq("_id", carrierIdObj)).FirstOrDefaultAsync(ct);
        if (existingCarrier != null)
            throw new InvalidOperationException($"Carrier with _id {carrierIdObj} already exists in target. Migration aborted to avoid duplicate.");

        var newCarrier = new BsonDocument { ["_id"] = carrierIdObj };
        foreach (var e in carrier)
        {
            if (e.Name == "_id") continue;
            if (e.Name == "CreatedBy") { newCarrier["CreatedBy"] = createdBy; continue; }
            if (e.Name == "UpdatedBy") { newCarrier["UpdatedBy"] = updatedBy; continue; }
            if (e.Name == "CreatedOnUtc") { newCarrier["CreatedOnUtc"] = now; continue; }
            if (e.Name == "UpdatedOnUtc") { newCarrier["UpdatedOnUtc"] = now; continue; }
            newCarrier[e.Name] = e.Value.Clone();
        }

        await carrierCollTarget.InsertOneAsync(newCarrier, cancellationToken: ct);

        foreach (var sl in serviceLevels)
        {
            var slId = sl["_id"];
            var existingSl = await slCollTarget.Find(Builders<BsonDocument>.Filter.Eq("_id", slId)).FirstOrDefaultAsync(ct);
            if (existingSl != null)
                throw new InvalidOperationException($"Service level with _id {slId} already exists in target. Migration aborted.");

            // Copy each and every field from source, preserve _id and Carrier_Id, only overwrite audit fields
            var newSl = new BsonDocument { ["_id"] = slId, ["Carrier_Id"] = carrierIdObj };
            foreach (var e in sl)
            {
                if (e.Name == "_id" || e.Name == "Carrier_Id") continue;
                if (e.Name == "CreatedBy") { newSl["CreatedBy"] = createdBy; continue; }
                if (e.Name == "UpdatedBy") { newSl["UpdatedBy"] = updatedBy; continue; }
                if (e.Name == "CreatedOnUtc") { newSl["CreatedOnUtc"] = BsonNull.Value; continue; }
                if (e.Name == "UpdatedOnUtc") { newSl["UpdatedOnUtc"] = BsonNull.Value; continue; }
                newSl[e.Name] = e.Value.Clone();
            }
            if (!newSl.Contains("Deleted")) newSl["Deleted"] = false;
            await slCollTarget.InsertOneAsync(newSl, cancellationToken: ct);
        }

        return new MigrationResult { CarrierId = carrierIdObj.ToString(), ServiceLevelsCount = serviceLevels.Count };
    }
}
