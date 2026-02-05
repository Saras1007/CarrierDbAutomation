using CarrierDbApi.Config;
using CarrierDbApi.Models;
using MongoDB.Driver;

namespace CarrierDbApi.Services;

public interface IMigrationService
{
    Task<MigrationPreviewResult?> GetCarrierPreviewAsync(IMongoClient client, string databaseName, string carrierId, CancellationToken ct = default);
    Task<MigrationResult> MigrateCarrierAsync(IMongoClient sourceClient, IMongoClient targetClient, string sourceDb, string targetDb, string carrierId, DefaultsConfig targetDefaults, List<string> companyIds, CancellationToken ct = default);
}

public class MigrationPreviewResult
{
    public string CarrierId { get; set; } = "";
    public string DisplayName { get; set; } = "";
    public string? Scac { get; set; }
    public string? Description { get; set; }
    public int ServiceLevelsCount { get; set; }
}

public class MigrationResult
{
    public string CarrierId { get; set; } = "";
    public int ServiceLevelsCount { get; set; }
}
