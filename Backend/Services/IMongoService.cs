using MongoDB.Driver;

namespace CarrierDbApi.Services;

public interface IMongoService
{
    Task<IMongoClient> ConnectAsync(string connectionUrlTemplate, string username, string password, CancellationToken ct = default);
    Task PingAsync(IMongoClient client, CancellationToken ct = default);
}
