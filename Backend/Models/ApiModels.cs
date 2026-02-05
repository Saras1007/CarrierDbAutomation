namespace CarrierDbApi.Models;

public class ConnectRequest
{
    public string EnvironmentId { get; set; } = "";
    public string Username { get; set; } = "";
    public string Password { get; set; } = "";
}

public class CompanyDto
{
    public string Id { get; set; } = "";
    public string DisplayName { get; set; } = "";
}

public class SpecialServiceDto
{
    public string Id { get; set; } = "";
    public string DisplayName { get; set; } = "";
    public string SystemName { get; set; } = "";
}

public class CreateCarrierPayload
{
    public string DisplayName { get; set; } = "";
    public string SystemName { get; set; } = "";
    public string? Description { get; set; }
    public string? Scac { get; set; }
    public string? Website { get; set; }
    public string? LogoUrl { get; set; }
    public string AccountForm { get; set; } = "";
    public string CarrierType { get; set; } = "LTL";
    public string? DefaultLabelType { get; set; }
    public CarrierSettingsPayload? CarrierSettings { get; set; }
    public List<string> CompanyIds { get; set; } = new();
    public List<string> SpecialServices { get; set; } = new();
}

public class AddServiceLevelsRequest
{
    public string EnvironmentId { get; set; } = "";
    public string Username { get; set; } = "";
    public string Password { get; set; } = "";
    public string CarrierId { get; set; } = "";
    public List<ServiceLevelPayload> ServiceLevels { get; set; } = new();
}

public class CarrierSettingsPayload
{
    public bool EnableRateShop { get; set; } = true;
    public bool EnableCustomTrackingNumber { get; set; } = true;
    public bool EnableCustomRates { get; set; } = true;
    public bool EnableInternational { get; set; }
    public bool EnableTracking { get; set; }
    public bool EnableSpotQuote { get; set; }
    public bool EnableFreightAudit { get; set; }
    public bool EnabelShipmentCancel { get; set; }
    public bool EnableAccounts { get; set; } = true;
    public string? TrackingUrl { get; set; }
}

public class ServiceLevelPayload
{
    public string DisplayName { get; set; } = "";
    public string? Description { get; set; }
    public string? SystemCode { get; set; }
    public string? CarrierReference { get; set; }
    public string? ServiceLevelType { get; set; }
    public bool Default { get; set; }
}

public class MigrateRequest
{
    public string SourceEnvironmentId { get; set; } = "";
    public string SourceUsername { get; set; } = "";
    public string SourcePassword { get; set; } = "";
    public string TargetEnvironmentId { get; set; } = "";
    public List<string>? TargetEnvironmentIds { get; set; }
    public string TargetUsername { get; set; } = "";
    public string TargetPassword { get; set; } = "";
    public string CarrierId { get; set; } = "";
    public List<string> CompanyIds { get; set; } = new();
}

/* Step 3 (optional): Tms_EntityForm */
public class CheckEntityFormRequest
{
    public string EnvironmentId { get; set; } = "";
    public string Username { get; set; } = "";
    public string Password { get; set; } = "";
    public string SystemName { get; set; } = "";
}

public class CreateEntityFormRequest
{
    public string EnvironmentId { get; set; } = "";
    public string Username { get; set; } = "";
    public string Password { get; set; } = "";
    public EntityFormPayload Payload { get; set; } = new();
}

public class EntityFormPayload
{
    public string Name { get; set; } = "";
    public string SystemName { get; set; } = "";
    public string? Description { get; set; }
    public List<EntityFormFieldPayload> FormFields { get; set; } = new();
}

public class EntityFormFieldPayload
{
    public string SystemName { get; set; } = "";
    public string DisplayName { get; set; } = "";
    public string? Description { get; set; }
    public string DataType { get; set; } = "string";
    public string FieldType { get; set; } = "input"; // input, password, dropdown
    public bool Required { get; set; }
    public string? Placeholder { get; set; }
    public string? GroupName { get; set; }
    public string? DefaultValue { get; set; }
    public int DisplayOrder { get; set; }
    public bool Active { get; set; } = true;
}
