using CarrierDbApi.Config;
using CarrierDbApi.Models;
using CarrierDbApi.Services;
using Microsoft.AspNetCore.Mvc;
using MongoDB.Driver;
using Swashbuckle.AspNetCore.Annotations;

namespace CarrierDbApi.Controllers;

[ApiController]
[Route("api")]
public class CarrierController : ControllerBase
{
    private readonly IConfigService _config;
    private readonly IMongoService _mongo;
    private readonly ICarrierService _carrier;
    private readonly IEntityFormService _entityForm;
    private readonly IMigrationService _migration;

    public CarrierController(IConfigService config, IMongoService mongo, ICarrierService carrier, IEntityFormService entityForm, IMigrationService migration)
    {
        _config = config;
        _mongo = mongo;
        _carrier = carrier;
        _entityForm = entityForm;
        _migration = migration;
    }

    [HttpGet("environments")]
    [SwaggerOperation(OperationId = "getEnvironments", Summary = "List environments")]
    public IActionResult GetEnvironments()
    {
        var config = _config.GetConfig();
        return Ok(new
        {
            environments = config.Environments.Select(e => new { id = e.Id, label = e.Label }),
            defaults = config.Defaults
        });
    }

    [HttpPost("connect")]
    [SwaggerOperation(OperationId = "connect", Summary = "Validate MongoDB connection")]
    public async Task<IActionResult> Connect([FromBody] ConnectRequest req, CancellationToken ct)
    {
        if (string.IsNullOrEmpty(req.EnvironmentId) || string.IsNullOrEmpty(req.Username) || string.IsNullOrEmpty(req.Password))
            return BadRequest(new { error = "environmentId, username and password are required" });
        var config = _config.GetConfig();
        var env = config.Environments.FirstOrDefault(e => e.Id == req.EnvironmentId);
        if (env == null) return BadRequest(new { error = "Environment not found" });
        try
        {
            var client = await _mongo.ConnectAsync(env.ConnectionUrlTemplate, req.Username, req.Password, ct);
            await _mongo.PingAsync(client, ct);
            return Ok(new { ok = true });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = ex.Message });
        }
    }

    [HttpPost("companies")]
    [SwaggerOperation(OperationId = "getCompanies", Summary = "Get companies from Tms_Company")]
    public async Task<IActionResult> GetCompanies([FromBody] ConnectRequest req, CancellationToken ct)
    {
        if (string.IsNullOrEmpty(req.EnvironmentId) || string.IsNullOrEmpty(req.Username) || string.IsNullOrEmpty(req.Password))
            return BadRequest(new { error = "environmentId, username and password are required" });
        var config = _config.GetConfig();
        var env = config.Environments.FirstOrDefault(e => e.Id == req.EnvironmentId);
        if (env == null) return BadRequest(new { error = "Environment not found" });
        try
        {
            var client = await _mongo.ConnectAsync(env.ConnectionUrlTemplate, req.Username, req.Password, ct);
            var dbName = env.DatabaseName ?? "piyovi";
            var companies = await _carrier.GetCompaniesAsync(client, dbName, ct);
            return Ok(new { companies });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = ex.Message });
        }
    }

    [HttpPost("special-services")]
    [SwaggerOperation(OperationId = "getSpecialServices", Summary = "Get special services from Tms_CarrierSpecialService")]
    public async Task<IActionResult> GetSpecialServices([FromBody] ConnectRequest req, CancellationToken ct)
    {
        if (string.IsNullOrEmpty(req.EnvironmentId) || string.IsNullOrEmpty(req.Username) || string.IsNullOrEmpty(req.Password))
            return BadRequest(new { error = "environmentId, username and password are required" });
        var config = _config.GetConfig();
        var env = config.Environments.FirstOrDefault(e => e.Id == req.EnvironmentId);
        if (env == null) return BadRequest(new { error = "Environment not found" });
        try
        {
            var client = await _mongo.ConnectAsync(env.ConnectionUrlTemplate, req.Username, req.Password, ct);
            var dbName = env.DatabaseName ?? "piyovi";
            var list = await _carrier.GetSpecialServicesAsync(client, dbName, ct);
            return Ok(new { specialServices = list });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = ex.Message });
        }
    }

    [HttpPost("carriers")]
    [SwaggerOperation(OperationId = "createCarrier", Summary = "Create a new carrier")]
    public async Task<IActionResult> CreateCarrier([FromBody] CreateCarrierRequest req, CancellationToken ct)
    {
        if (string.IsNullOrEmpty(req.EnvironmentId) || string.IsNullOrEmpty(req.Username) || string.IsNullOrEmpty(req.Password) || req.Payload == null)
            return BadRequest(new { error = "environmentId, username, password and payload are required" });
        if (string.IsNullOrWhiteSpace(req.Payload.DisplayName))
            return BadRequest(new { error = "payload.displayName is required" });
        if (string.IsNullOrWhiteSpace(req.Payload.SystemName))
            return BadRequest(new { error = "payload.systemName is required" });
        if (string.IsNullOrWhiteSpace(req.Payload.AccountForm))
            return BadRequest(new { error = "payload.accountForm (Metadata.AccountForm) is required" });
        var config = _config.GetConfig();
        var env = config.Environments.FirstOrDefault(e => e.Id == req.EnvironmentId);
        if (env == null) return BadRequest(new { error = "Environment not found" });
        var defaults = config.Defaults ?? new DefaultsConfig();
        try
        {
            var client = await _mongo.ConnectAsync(env.ConnectionUrlTemplate, req.Username, req.Password, ct);
            var dbName = env.DatabaseName ?? "piyovi";
            var result = await _carrier.CreateCarrierAsync(client, dbName, req.Payload, defaults, ct);
            return Ok(new { carrierId = result.CarrierId });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = ex.Message });
        }
    }

    [HttpPost("carriers/service-levels")]
    [SwaggerOperation(OperationId = "addServiceLevels", Summary = "Add service levels to a carrier (Step 2)")]
    public async Task<IActionResult> AddServiceLevels([FromBody] AddServiceLevelsRequest req, CancellationToken ct)
    {
        return await AddServiceLevelsImpl(req, ct);
    }

    private async Task<IActionResult> AddServiceLevelsImpl(AddServiceLevelsRequest req, CancellationToken ct)
    {
        if (req == null)
            return BadRequest(new { error = "Request body is required" });
        if (string.IsNullOrEmpty(req.EnvironmentId) || string.IsNullOrEmpty(req.Username) || string.IsNullOrEmpty(req.Password))
            return BadRequest(new { error = "environmentId, username and password are required" });
        if (string.IsNullOrWhiteSpace(req.CarrierId))
            return BadRequest(new { error = "carrierId is required" });
        if (req.ServiceLevels == null || req.ServiceLevels.Count == 0)
            return BadRequest(new { error = "At least one service level is required" });
        var config = _config.GetConfig();
        var env = config.Environments.FirstOrDefault(e => e.Id == req.EnvironmentId);
        if (env == null) return BadRequest(new { error = "Environment not found" });
        var defaults = config.Defaults ?? new DefaultsConfig();
        try
        {
            var client = await _mongo.ConnectAsync(env.ConnectionUrlTemplate, req.Username, req.Password, ct);
            var dbName = env.DatabaseName ?? "piyovi";
            var result = await _carrier.AddServiceLevelsAsync(client, dbName, req.CarrierId.Trim(), req.ServiceLevels, defaults, ct);
            return Ok(new { carrierId = result.CarrierId, insertedCount = result.InsertedCount });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = ex.Message });
        }
    }

    [HttpPost("entity-forms/check")]
    [SwaggerOperation(OperationId = "checkEntityForm", Summary = "Check if Tms_EntityForm exists by SystemName (Step 3)")]
    public async Task<IActionResult> CheckEntityForm([FromBody] CheckEntityFormRequest req, CancellationToken ct)
    {
        if (string.IsNullOrEmpty(req.EnvironmentId) || string.IsNullOrEmpty(req.Username) || string.IsNullOrEmpty(req.Password))
            return BadRequest(new { error = "environmentId, username and password are required" });
        if (string.IsNullOrWhiteSpace(req.SystemName))
            return BadRequest(new { error = "systemName is required" });
        var config = _config.GetConfig();
        var env = config.Environments.FirstOrDefault(e => e.Id == req.EnvironmentId);
        if (env == null) return BadRequest(new { error = "Environment not found" });
        try
        {
            var client = await _mongo.ConnectAsync(env.ConnectionUrlTemplate, req.Username, req.Password, ct);
            var dbName = env.DatabaseName ?? "piyovi";
            var exists = await _entityForm.ExistsBySystemNameAsync(client, dbName, req.SystemName.Trim(), ct);
            return Ok(new { exists });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = ex.Message });
        }
    }

    [HttpPost("entity-forms")]
    [SwaggerOperation(OperationId = "createEntityForm", Summary = "Create a new Tms_EntityForm (Step 3)")]
    public async Task<IActionResult> CreateEntityForm([FromBody] CreateEntityFormRequest req, CancellationToken ct)
    {
        if (string.IsNullOrEmpty(req.EnvironmentId) || string.IsNullOrEmpty(req.Username) || string.IsNullOrEmpty(req.Password) || req.Payload == null)
            return BadRequest(new { error = "environmentId, username, password and payload are required" });
        if (string.IsNullOrWhiteSpace(req.Payload.Name))
            return BadRequest(new { error = "payload.name is required" });
        if (string.IsNullOrWhiteSpace(req.Payload.SystemName))
            return BadRequest(new { error = "payload.systemName is required" });
        var config = _config.GetConfig();
        var env = config.Environments.FirstOrDefault(e => e.Id == req.EnvironmentId);
        if (env == null) return BadRequest(new { error = "Environment not found" });
        var defaults = config.Defaults ?? new DefaultsConfig();
        try
        {
            var client = await _mongo.ConnectAsync(env.ConnectionUrlTemplate, req.Username, req.Password, ct);
            var dbName = env.DatabaseName ?? "piyovi";
            var entityFormId = await _entityForm.CreateEntityFormAsync(client, dbName, req.Payload, defaults, ct);
            return Ok(new { entityFormId });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = ex.Message });
        }
    }

    [HttpPost("migrate/preview")]
    [SwaggerOperation(OperationId = "migratePreview", Summary = "Preview carrier before migration")]
    public async Task<IActionResult> MigratePreview([FromBody] MigratePreviewRequest req, CancellationToken ct)
    {
        if (string.IsNullOrEmpty(req.EnvironmentId) || string.IsNullOrEmpty(req.Username) || string.IsNullOrEmpty(req.Password) || string.IsNullOrEmpty(req.CarrierId))
            return BadRequest(new { error = "environmentId, username, password and carrierId are required" });
        var config = _config.GetConfig();
        var env = config.Environments.FirstOrDefault(e => e.Id == req.EnvironmentId);
        if (env == null) return BadRequest(new { error = "Environment not found" });
        try
        {
            var client = await _mongo.ConnectAsync(env.ConnectionUrlTemplate, req.Username, req.Password, ct);
            var dbName = env.DatabaseName ?? "piyovi";
            var preview = await _migration.GetCarrierPreviewAsync(client, dbName, req.CarrierId, ct);
            if (preview == null) return NotFound(new { error = "Carrier not found" });
            return Ok(new { carrier = preview, serviceLevelsCount = preview.ServiceLevelsCount });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = ex.Message });
        }
    }

    [HttpPost("migrate")]
    [SwaggerOperation(OperationId = "migrate", Summary = "Run carrier migration from source to one or more targets. Supports multiple carrier IDs and multiple destination environments.")]
    public async Task<IActionResult> Migrate([FromBody] MigrateRequest req, CancellationToken ct)
    {
        if (string.IsNullOrEmpty(req.SourceEnvironmentId) || string.IsNullOrEmpty(req.SourceUsername) || string.IsNullOrEmpty(req.SourcePassword)
            || string.IsNullOrEmpty(req.TargetUsername) || string.IsNullOrEmpty(req.TargetPassword)
            || string.IsNullOrEmpty(req.CarrierId))
            return BadRequest(new { error = "Source env, target credentials and carrierId are required" });

        var targetIds = (req.TargetEnvironmentIds != null && req.TargetEnvironmentIds.Count > 0)
            ? req.TargetEnvironmentIds.Distinct().ToList()
            : (string.IsNullOrWhiteSpace(req.TargetEnvironmentId) ? new List<string>() : new List<string> { req.TargetEnvironmentId.Trim() });
        if (targetIds.Count == 0)
            return BadRequest(new { error = "At least one target environment is required (targetEnvironmentId or targetEnvironmentIds)" });

        var carrierIds = req.CarrierId
            .Split(new[] { ',' }, StringSplitOptions.RemoveEmptyEntries)
            .Select(x => x.Trim())
            .Where(x => !string.IsNullOrWhiteSpace(x))
            .Distinct()
            .ToList();
        if (carrierIds.Count == 0)
            return BadRequest(new { error = "At least one carrier _id is required (comma-separated for multiple)" });

        var config = _config.GetConfig();
        var sourceEnv = config.Environments.FirstOrDefault(e => e.Id == req.SourceEnvironmentId);
        if (sourceEnv == null) return BadRequest(new { error = "Source environment not found" });

        var results = new List<object>();
        var successCount = 0;

        try
        {
            var sourceClient = await _mongo.ConnectAsync(sourceEnv.ConnectionUrlTemplate, req.SourceUsername, req.SourcePassword, ct);
            var sourceDb = sourceEnv.DatabaseName ?? "piyovi";
            var companyIds = req.CompanyIds ?? new List<string>();

            try
            {
                foreach (var targetId in targetIds)
                {
                    if (string.Equals(targetId, req.SourceEnvironmentId, StringComparison.OrdinalIgnoreCase))
                    {
                        results.Add(new { targetEnvironmentId = targetId, carrierId = (string?)null, success = false, error = "Target cannot be same as source" });
                        continue;
                    }
                    var targetEnv = config.Environments.FirstOrDefault(e => e.Id == targetId);
                    if (targetEnv == null)
                    {
                        results.Add(new { targetEnvironmentId = targetId, carrierId = (string?)null, success = false, error = "Environment not found" });
                        continue;
                    }

                    IMongoClient? targetClient = null;
                    try
                    {
                        targetClient = await _mongo.ConnectAsync(targetEnv.ConnectionUrlTemplate, req.TargetUsername, req.TargetPassword, ct);
                        var targetDb = targetEnv.DatabaseName ?? "piyovi";
                        var defaults = config.Defaults ?? new DefaultsConfig();
                        defaults = new DefaultsConfig
                        {
                            SystemCode = defaults.SystemCode,
                            SystemName = defaults.SystemName,
                            DefaultCreatedBy = targetEnv.DefaultCreatedBy ?? defaults.DefaultCreatedBy,
                            DefaultUpdatedBy = targetEnv.DefaultUpdatedBy ?? defaults.DefaultUpdatedBy
                        };

                        foreach (var cid in carrierIds)
                        {
                            try
                            {
                                var result = await _migration.MigrateCarrierAsync(sourceClient, targetClient, sourceDb, targetDb, cid, defaults, companyIds, ct);
                                results.Add(new { targetEnvironmentId = targetId, carrierId = cid, success = true, result = new { carrierId = result.CarrierId, serviceLevelsCount = result.ServiceLevelsCount } });
                                successCount++;
                            }
                            catch (Exception ex)
                            {
                                results.Add(new { targetEnvironmentId = targetId, carrierId = cid, success = false, error = ex.Message });
                            }
                        }
                    }
                    finally
                    {
                        (targetClient as IDisposable)?.Dispose();
                    }
                }

                return Ok(new { results, summary = new { total = results.Count, success = successCount, failed = results.Count - successCount } });
            }
            finally
            {
                (sourceClient as IDisposable)?.Dispose();
            }
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = ex.Message });
        }
    }
}

public class CreateCarrierRequest
{
    public string EnvironmentId { get; set; } = "";
    public string Username { get; set; } = "";
    public string Password { get; set; } = "";
    public CreateCarrierPayload? Payload { get; set; }
}

public class MigratePreviewRequest
{
    public string EnvironmentId { get; set; } = "";
    public string Username { get; set; } = "";
    public string Password { get; set; } = "";
    public string CarrierId { get; set; } = "";
}
