using System.Text;
// v1.0.2 - Trigger Railway deployment with Gateway IP OriginShield & Swagger
using EnterpriseConnect.BuildingBlocks.Infrastructure.Extensions;
using EnterpriseConnect.BuildingBlocks.Infrastructure.Security;
using EnterpriseConnect.RemoteService.Api.Extensions;
using EnterpriseConnect.RemoteService.Api.Hubs;
using EnterpriseConnect.RemoteService.Api.Middleware;
using EnterpriseConnect.RemoteService.Api.Services;
using EnterpriseConnect.RemoteService.Application;
using EnterpriseConnect.RemoteService.Application.Common.Interfaces;
using EnterpriseConnect.RemoteService.Infrastructure;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;

var builder = WebApplication.CreateBuilder(args);

// 1. Core Services & Clean Architecture Layers
builder.Services.AddRemoteApplication();
builder.Services.AddRemoteInfrastructure(builder.Configuration);
builder.Services.AddDistributedAuditClient();
builder.Services.AddEnterpriseHealthChecks();

// 2. JWT Authentication & SignalR Token Support
var rawJwtKey = builder.Configuration["JwtSettings:Secret"]
    ?? Environment.GetEnvironmentVariable("JwtSettings__Secret")
    ?? Environment.GetEnvironmentVariable("JWT_SECRET");

var jwtKey = rawJwtKey?.Trim('"', '\'', ' ');

if (string.IsNullOrWhiteSpace(jwtKey))
{
    throw new InvalidOperationException("RemoteService: Cấu hình 'JwtSettings:Secret' không được để trống.");
}

var jwtIssuer = (builder.Configuration["JwtSettings:Issuer"] ?? "EnterpriseConnect.IdentityService").Trim('"', '\'', ' ');
var jwtAudience = (builder.Configuration["JwtSettings:Audience"] ?? "EnterpriseConnect.Clients").Trim('"', '\'', ' ');
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.RequireHttpsMetadata = false;
        options.SaveToken = true;
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey)),
            ValidateIssuer = true,
            ValidIssuer = builder.Configuration["JwtSettings:Issuer"] ?? "EnterpriseConnect.IdentityService",
            ValidateAudience = true,
            ValidAudience = builder.Configuration["JwtSettings:Audience"] ?? "EnterpriseConnect.Clients",
            ValidateLifetime = true,
            ClockSkew = TimeSpan.Zero
        };

        options.Events = new JwtBearerEvents
        {
            OnMessageReceived = context =>
            {
                var authHeader = context.Request.Headers["Authorization"].FirstOrDefault();
                if (!string.IsNullOrEmpty(authHeader))
                {
                    context.Token = authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase)
                        ? authHeader.Substring("Bearer ".Length).Trim() : authHeader.Trim();
                }

                var accessToken = context.Request.Query["access_token"];
                if (!string.IsNullOrEmpty(accessToken) && context.HttpContext.Request.Path.StartsWithSegments("/hubs"))
                {
                    context.Token = accessToken;
                }
                return Task.CompletedTask;
            }
        };
    });

builder.Services.AddAuthorization();

// 3. API, CORS & SignalR Real-time Hub
builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
    {
        policy.SetIsOriginAllowed(origin =>
                  Uri.TryCreate(origin?.Trim().TrimEnd('/'), UriKind.Absolute, out var u) &&
                  (u.Host.Equals("ec.hugonef.id.vn", StringComparison.OrdinalIgnoreCase) ||
                   u.Host.EndsWith(".hugonef.id.vn", StringComparison.OrdinalIgnoreCase) ||
                   u.Host.Equals("localhost", StringComparison.OrdinalIgnoreCase) ||
                   u.Host.Equals("127.0.0.1", StringComparison.OrdinalIgnoreCase)))
              .AllowAnyMethod().AllowAnyHeader().AllowCredentials();
    });
});

builder.Services.AddControllers();
builder.Services.AddRemoteForwardedHeaders();
builder.Services.AddSignalR();
builder.Services.AddScoped<IRemoteNotificationService, RemoteNotificationService>();
builder.Services.AddRemoteSwagger();

var app = builder.Build();

// 4. Auto-migration
using (var scope = app.Services.CreateScope())
{
    var dbContext = scope.ServiceProvider.GetRequiredService<EnterpriseConnect.RemoteService.Infrastructure.Persistence.Context.RemoteDbContext>();
    Microsoft.EntityFrameworkCore.RelationalDatabaseFacadeExtensions.Migrate(dbContext.Database);
}

// 5. Request Pipeline
app.UseForwardedHeaders();
app.UseCors();
app.UseRemoteSwagger(app.Environment);
app.UseOriginShield();
app.UseMiddleware<ExceptionHandlingMiddleware>();

app.UseHttpsRedirection();
app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();
app.MapHub<RemoteHub>("/hubs/remote");
app.MapEnterpriseHealthChecks();

app.MapGet("/", () => Results.Ok("EnterpriseConnect RemoteService & RemoteHub is running..."));

app.Run();

public partial class Program { }
