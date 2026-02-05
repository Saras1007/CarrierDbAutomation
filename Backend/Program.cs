using CarrierDbApi.Services;
using Microsoft.OpenApi.Models;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new OpenApiInfo { Title = "Carrier DB API", Version = "v1", Description = "Create and migrate carriers in MongoDB (Tms_Carrier, Tms_CarrierServiceLevel)." });
    c.CustomSchemaIds(type => type.FullName?.Replace("+", ".") ?? type.Name);
    c.EnableAnnotations();
});
builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
    {
        policy.AllowAnyOrigin().AllowAnyMethod().AllowAnyHeader();
    });
});

builder.Services.AddSingleton<IConfigService, ConfigService>();
builder.Services.AddScoped<IMongoService, MongoService>();
builder.Services.AddScoped<ICarrierService, CarrierService>();
builder.Services.AddScoped<IEntityFormService, EntityFormService>();
builder.Services.AddScoped<IMigrationService, MigrationService>();

var app = builder.Build();

app.UseCors();
app.UseSwagger();
app.UseSwaggerUI(c => c.SwaggerEndpoint("/swagger/v1/swagger.json", "Carrier DB API v1"));
app.MapControllers();

app.Run();
