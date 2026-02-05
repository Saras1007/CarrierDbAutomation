using CarrierDbApi.Config;
using CarrierDbApi.Models;
using MongoDB.Driver;

namespace CarrierDbApi.Services;

public interface IEntityFormService
{
    Task<bool> ExistsBySystemNameAsync(IMongoClient client, string databaseName, string systemName, CancellationToken ct = default);
    Task<string> CreateEntityFormAsync(IMongoClient client, string databaseName, EntityFormPayload payload, DefaultsConfig defaults, CancellationToken ct = default);
}
