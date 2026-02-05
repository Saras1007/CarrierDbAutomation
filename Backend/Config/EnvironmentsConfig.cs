using System.Text.Json.Serialization;

namespace CarrierDbApi.Config;

public class EnvironmentsConfig
{
    [JsonPropertyName("environments")]
    public List<EnvironmentEntry> Environments { get; set; } = new();
    [JsonPropertyName("defaults")]
    public DefaultsConfig? Defaults { get; set; }
}

public class EnvironmentEntry
{
    [JsonPropertyName("id")]
    public string Id { get; set; } = "";
    [JsonPropertyName("label")]
    public string Label { get; set; } = "";
    [JsonPropertyName("connectionUrlTemplate")]
    public string ConnectionUrlTemplate { get; set; } = "";
    [JsonPropertyName("databaseName")]
    public string DatabaseName { get; set; } = "piyovi";
    [JsonPropertyName("defaultCreatedBy")]
    public string? DefaultCreatedBy { get; set; }
    [JsonPropertyName("defaultUpdatedBy")]
    public string? DefaultUpdatedBy { get; set; }
}

public class DefaultsConfig
{
    [JsonPropertyName("systemCode")]
    public string? SystemCode { get; set; }
    [JsonPropertyName("systemName")]
    public string? SystemName { get; set; }
    [JsonPropertyName("defaultCreatedBy")]
    public string? DefaultCreatedBy { get; set; }
    [JsonPropertyName("defaultUpdatedBy")]
    public string? DefaultUpdatedBy { get; set; }
}
