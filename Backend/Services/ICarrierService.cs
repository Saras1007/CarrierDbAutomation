using CarrierDbApi.Config;
using CarrierDbApi.Models;
using MongoDB.Driver;

namespace CarrierDbApi.Services;

public interface ICarrierService
{
    Task<List<CompanyDto>> GetCompaniesAsync(IMongoClient client, string databaseName, CancellationToken ct = default);
    Task<List<SpecialServiceDto>> GetSpecialServicesAsync(IMongoClient client, string databaseName, CancellationToken ct = default);
    Task<CreateCarrierResult> CreateCarrierAsync(IMongoClient client, string databaseName, CreateCarrierPayload payload, DefaultsConfig defaults, CancellationToken ct = default);
    Task<AddServiceLevelsResult> AddServiceLevelsAsync(IMongoClient client, string databaseName, string carrierId, List<ServiceLevelPayload> serviceLevels, DefaultsConfig defaults, CancellationToken ct = default);
}

public class CreateCarrierResult
{
    public string CarrierId { get; set; } = "";
}

public class AddServiceLevelsResult
{
    public string CarrierId { get; set; } = "";
    public int InsertedCount { get; set; }
}
