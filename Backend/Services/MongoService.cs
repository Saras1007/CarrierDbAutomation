using MongoDB.Driver;

namespace CarrierDbApi.Services;

public class MongoService : IMongoService
{
    public Task<IMongoClient> ConnectAsync(string connectionUrlTemplate, string username, string password, CancellationToken ct = default)
    {
        var url = connectionUrlTemplate
            .Replace("<USER>", Uri.EscapeDataString(username))
            .Replace("<PASSWORD>", Uri.EscapeDataString(password));
        var client = new MongoClient(url);
        return Task.FromResult<IMongoClient>(client);
    }

    public async Task PingAsync(IMongoClient client, CancellationToken ct = default)
    {
        await client.ListDatabasesAsync(ct);
    }
}
