using CarrierDbApi.Config;

namespace CarrierDbApi.Services;

public interface IConfigService
{
    EnvironmentsConfig GetConfig();
}
