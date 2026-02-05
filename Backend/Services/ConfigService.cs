using System.Text.Json;
using CarrierDbApi.Config;
using Microsoft.AspNetCore.Hosting;

namespace CarrierDbApi.Services;

public class ConfigService : IConfigService
{
    private readonly string _configPath;
    private EnvironmentsConfig? _cached;

    public ConfigService(IConfiguration configuration, IWebHostEnvironment env)
    {
        var path = configuration["EnvironmentsConfigPath"] ?? "config/environments.json";
        _configPath = Path.Combine(env.ContentRootPath, path);
        if (!File.Exists(_configPath))
            _configPath = Path.Combine(env.ContentRootPath, "config", "environments.json.example");
    }

    public EnvironmentsConfig GetConfig()
    {
        if (_cached != null) return _cached;
        var json = File.ReadAllText(_configPath);
        _cached = JsonSerializer.Deserialize<EnvironmentsConfig>(json)
            ?? new EnvironmentsConfig();
        return _cached;
    }
}
