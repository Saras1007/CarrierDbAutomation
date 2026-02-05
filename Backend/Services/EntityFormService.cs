using CarrierDbApi.Config;
using CarrierDbApi.Models;
using MongoDB.Bson;
using MongoDB.Driver;

namespace CarrierDbApi.Services;

public class EntityFormService : IEntityFormService
{
    private const string CollEntityForm = "Tms_EntityForm";

    public async Task<bool> ExistsBySystemNameAsync(IMongoClient client, string databaseName, string systemName, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(systemName)) return false;
        var db = client.GetDatabase(databaseName);
        var coll = db.GetCollection<BsonDocument>(CollEntityForm);
        var filter = Builders<BsonDocument>.Filter.And(
            Builders<BsonDocument>.Filter.Eq("SystemName", systemName.Trim()),
            Builders<BsonDocument>.Filter.Ne("Deleted", true));
        var count = await coll.CountDocumentsAsync(filter, cancellationToken: ct);
        return count > 0;
    }

    public async Task<string> CreateEntityFormAsync(IMongoClient client, string databaseName, EntityFormPayload payload, DefaultsConfig defaults, CancellationToken ct = default)
    {
        var db = client.GetDatabase(databaseName);
        var coll = db.GetCollection<BsonDocument>(CollEntityForm);

        var now = DateTime.UtcNow;
        var createdBy = ObjectId.Parse(defaults.DefaultCreatedBy ?? "5a9a63c78c716d51788dd99d");
        var updatedBy = ObjectId.Parse(defaults.DefaultUpdatedBy ?? "5a9a63c78c716d51788dd99d");

        var name = (payload.Name ?? "").Trim();
        var systemName = (payload.SystemName ?? "").Trim();
        if (string.IsNullOrEmpty(name) || string.IsNullOrEmpty(systemName))
            throw new ArgumentException("Name and SystemName are required.");

        var formFieldsArray = new BsonArray();
        var order = 0;
        foreach (var f in payload.FormFields ?? new List<EntityFormFieldPayload>())
        {
            order++;
            var displayOrder = f.DisplayOrder > 0 ? f.DisplayOrder : order;
            formFieldsArray.Add(new BsonDocument
            {
                ["SystemName"] = (f.SystemName ?? "").Trim(),
                ["DisplayName"] = (f.DisplayName ?? "").Trim(),
                ["Description"] = f.Description ?? "",
                ["DataType"] = f.DataType ?? "string",
                ["FieldType"] = f.FieldType ?? "input",
                ["Required"] = f.Required,
                ["Placeholder"] = BsonValue.Create(string.IsNullOrEmpty(f.Placeholder) ? null : f.Placeholder),
                ["GroupName"] = f.GroupName ?? "",
                ["DefaultValue"] = f.DefaultValue ?? "",
                ["Validations"] = new BsonArray(),
                ["Metadata"] = new BsonDocument(),
                ["DisplayOrder"] = displayOrder,
                ["Active"] = f.Active,
                ["CustomProperties"] = new BsonDocument()
            });
        }

        var doc = new BsonDocument
        {
            ["Name"] = name,
            ["SystemName"] = systemName,
            ["Description"] = payload.Description ?? "",
            ["Active"] = true,
            ["Metadata"] = new BsonDocument(),
            ["Deleted"] = false,
            ["CreatedBy"] = createdBy,
            ["CreatedOnUtc"] = now,
            ["UpdatedBy"] = updatedBy,
            ["UpdatedOnUtc"] = now,
            ["CustomProperties"] = new BsonDocument(),
            ["FormFields"] = formFieldsArray
        };

        await coll.InsertOneAsync(doc, cancellationToken: ct);
        return doc["_id"].AsObjectId.ToString();
    }
}
